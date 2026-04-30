"use client";

// CareTeamManager — lists connected providers and allows connecting via invite code.

import { useState, useTransition } from "react";
import { connectToProvider, disconnectFromProvider } from "./actions";
import type { ProviderProfile } from "@/lib/types";

type ConnectedProvider = ProviderProfile & { connected_at: string };

export default function CareTeamManager({
  providers,
}: {
  providers: ConnectedProvider[];
}) {
  const [inviteCode, setInviteCode] = useState("");
  const [isPending, startTransition] = useTransition();
  const [connectError, setConnectError] = useState<string | null>(null);
  const [connectSuccess, setConnectSuccess] = useState<string | null>(null);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState<{ id: string; name: string } | null>(null);

  function handleConnect() {
    if (!inviteCode.trim()) return;
    setConnectError(null);
    setConnectSuccess(null);
    startTransition(async () => {
      const result = await connectToProvider(inviteCode);
      if (result.error) {
        setConnectError(result.error);
      } else {
        setInviteCode("");
        const statusSuffix =
          result.verificationStatus === "verified"
            ? " (verified)"
            : result.verificationStatus === "pending"
            ? " (verification pending)"
            : "";
        setConnectSuccess(`Connected to ${result.providerName}${statusSuffix}.`);
        setTimeout(() => setConnectSuccess(null), 4000);
      }
    });
  }

  function handleDisconnect(providerUserId: string) {
    setDisconnectError(null);
    startTransition(async () => {
      const result = await disconnectFromProvider(providerUserId);
      if (result.error) setDisconnectError(result.error);
      else setDisconnecting(null);
    });
  }

  return (
    <div className="space-y-8">
      {/* Connected providers list */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-700">
          Connected providers
          {providers.length > 0 && (
            <span className="ml-2 text-sm font-normal text-gray-400">({providers.length})</span>
          )}
        </h2>

        {disconnectError && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-600">{disconnectError}</p>
        )}

        {providers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
            <p className="text-base text-gray-400">No providers connected yet.</p>
            <p className="text-sm text-gray-400 mt-1">
              Use the form below to connect to your doctor or care provider.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {providers.map((p) => (
              <div
                key={p.user_id}
                className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-gray-900">{p.full_name}</p>
                    <p className="text-base text-gray-500">{p.specialty}</p>
                    {p.practice_name && (
                      <p className="text-sm text-gray-400">{p.practice_name}</p>
                    )}
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-sm font-medium mt-1 ${
                      p.verification_status === "verified"
                        ? "bg-emerald-50 text-emerald-700"
                        : p.verification_status === "pending"
                        ? "bg-amber-50 text-amber-700"
                        : "bg-gray-100 text-gray-600"
                    }`}>
                      {p.verification_status === "verified"
                        ? "Verified provider"
                        : p.verification_status === "pending"
                        ? "Verification pending"
                        : "Unverified provider"}
                    </span>
                    <p className="text-sm text-gray-400 mt-1">
                      Connected{" "}
                      {new Date(p.connected_at).toLocaleDateString("en-US", {
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <button
                    onClick={() => setDisconnecting({ id: p.user_id, name: p.full_name })}
                    disabled={isPending}
                    className="rounded-lg border border-gray-200 px-4 py-1.5 text-sm text-gray-400 hover:border-rose-200 hover:text-rose-500 transition-colors disabled:opacity-50 shrink-0"
                  >
                    Disconnect
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connect via invite code */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-700">Connect to a provider</h2>
          <p className="text-sm text-gray-400 mt-0.5">
            Ask your doctor or care provider for their 6-character invite code.
          </p>
        </div>

        <div className="flex gap-3">
          <input
            type="text"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            maxLength={6}
            placeholder="e.g. AB12CD"
            className="w-40 rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 font-mono tracking-widest text-center focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
          />
          <button
            onClick={handleConnect}
            disabled={isPending || inviteCode.trim().length !== 6}
            className="rounded-xl bg-rose-500 px-5 py-3 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? "Connecting…" : "Connect"}
          </button>
        </div>

        {connectError && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-base text-red-600">{connectError}</p>
        )}
        {connectSuccess && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-base text-emerald-700">
            {connectSuccess}
          </p>
        )}
      </div>

      {disconnecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900">Disconnect provider?</h3>
            <p className="mt-1 text-base text-gray-600">
              {disconnecting.name} will no longer be able to view your check-ins, trends, or reports.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisconnecting(null)}
                disabled={isPending}
                className="rounded-lg border border-gray-200 px-4 py-1.5 text-base text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDisconnect(disconnecting.id)}
                disabled={isPending}
                className="rounded-lg bg-red-600 px-4 py-1.5 text-base font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isPending ? "Disconnecting..." : "Disconnect"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
