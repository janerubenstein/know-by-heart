"use client";

// CareTeamSection — compact care team panel shown at the top of /dashboard/messages.
// Reuses connectToProvider / disconnectFromProvider server actions from careteam/actions.
// Shows provider cards in a horizontal row + collapsible invite-code form.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { connectToProvider, disconnectFromProvider } from "@/app/dashboard/careteam/actions";

export type ConnectedProvider = {
  user_id: string;
  full_name: string;
  specialty: string;
  practice_name: string | null;
  verification_status: "unverified" | "pending" | "verified";
  connected_at: string;
};

// ─── Verification badge ───────────────────────────────────────────────────────

function VerificationBadge({ status }: { status: ConnectedProvider["verification_status"] }) {
  if (status === "verified") {
    return (
      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
        Verified
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
        Pending
      </span>
    );
  }
  return null;
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function CareTeamSection({
  providers: initialProviders,
}: {
  providers: ConnectedProvider[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Invite code form — collapsed by default when providers exist, open when none
  const [showConnect, setShowConnect] = useState(initialProviders.length === 0);
  const [inviteCode, setInviteCode] = useState("");
  const [connectError, setConnectError] = useState<string | null>(null);
  const [connectSuccess, setConnectSuccess] = useState<string | null>(null);

  // Disconnect confirmation state
  const [disconnecting, setDisconnecting] = useState<{ id: string; name: string } | null>(null);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  function handleConnect() {
    if (inviteCode.trim().length !== 6) return;
    setConnectError(null);
    setConnectSuccess(null);
    startTransition(async () => {
      const result = await connectToProvider(inviteCode);
      if (result.error) {
        setConnectError(result.error);
      } else {
        setInviteCode("");
        setShowConnect(false);
        const statusSuffix =
          result.verificationStatus === "verified"
            ? " (verified)"
            : result.verificationStatus === "pending"
            ? " (verification pending)"
            : "";
        setConnectSuccess(`Connected to ${result.providerName}${statusSuffix}.`);
        setTimeout(() => setConnectSuccess(null), 5000);
        // Refresh server data so the new provider card and thread appear
        router.refresh();
      }
    });
  }

  function handleDisconnect(providerUserId: string) {
    setDisconnectError(null);
    startTransition(async () => {
      const result = await disconnectFromProvider(providerUserId);
      if (result.error) {
        setDisconnectError(result.error);
      } else {
        setDisconnecting(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold uppercase tracking-widest text-gray-400">My Care Team</p>
        {initialProviders.length > 0 && (
          <button
            onClick={() => setShowConnect((v) => !v)}
            className="text-sm text-rose-600 hover:text-rose-700 font-medium transition-colors"
          >
            {showConnect ? "Cancel" : "+ Connect a provider"}
          </button>
        )}
      </div>

      {/* Error from disconnect attempt */}
      {disconnectError && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-600">{disconnectError}</p>
      )}

      {/* Success banner */}
      {connectSuccess && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-base text-emerald-700">{connectSuccess}</p>
      )}

      {/* Provider cards — horizontal wrapping row */}
      {initialProviders.length === 0 ? (
        <p className="text-base text-gray-400">No providers connected yet.</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {initialProviders.map((p) => (
            <div
              key={p.user_id}
              className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white px-4 py-3 shadow-sm min-w-0"
            >
              {/* Provider info */}
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold text-gray-900 text-base leading-snug">{p.full_name}</p>
                <p className="text-sm text-gray-500">{p.specialty}</p>
                {p.practice_name && (
                  <p className="text-sm text-gray-400 truncate max-w-[140px]">{p.practice_name}</p>
                )}
                <VerificationBadge status={p.verification_status} />
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-1.5 shrink-0">
                <Link
                  href={`/dashboard/messages/${p.user_id}`}
                  className="rounded-lg bg-rose-500 px-4 py-1.5 text-sm font-medium text-white hover:bg-rose-600 transition-colors text-center"
                >
                  Message
                </Link>
                <button
                  onClick={() => setDisconnecting({ id: p.user_id, name: p.full_name })}
                  disabled={isPending}
                  className="rounded-lg border border-gray-200 px-4 py-1 text-[11px] text-gray-400 hover:border-rose-200 hover:text-rose-500 transition-colors disabled:opacity-50 text-center"
                >
                  Disconnect
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Invite code form — shown when expanded or when no providers */}
      {showConnect && (
        <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4 space-y-3">
          <p className="text-sm text-gray-500">
            Ask your doctor or care provider for their 6-character invite code.
          </p>
          <div className="flex gap-2 items-center">
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              maxLength={6}
              placeholder="AB12CD"
              className="w-32 rounded-xl border border-gray-200 bg-white px-4 py-3 text-base font-mono tracking-widest text-center focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
            />
            <button
              onClick={handleConnect}
              disabled={isPending || inviteCode.trim().length !== 6}
              className="rounded-xl bg-rose-500 px-4 py-3 text-base font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? "Connecting…" : "Connect"}
            </button>
          </div>
          {connectError && (
            <p className="text-base text-red-600">{connectError}</p>
          )}
        </div>
      )}

      {/* Disconnect confirmation modal */}
      {disconnecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-xl">
            <p className="font-semibold text-gray-900">Disconnect provider?</p>
            <p className="mt-1 text-base text-gray-600">
              {disconnecting.name} will no longer be able to view your check-ins, trends, or reports.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setDisconnecting(null)}
                disabled={isPending}
                className="rounded-lg border border-gray-200 px-4 py-1.5 text-base text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDisconnect(disconnecting.id)}
                disabled={isPending}
                className="rounded-lg bg-red-600 px-4 py-1.5 text-base font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isPending ? "Disconnecting…" : "Disconnect"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
