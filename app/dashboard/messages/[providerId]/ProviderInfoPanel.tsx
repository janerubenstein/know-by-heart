"use client";

// ProviderInfoPanel — ⓘ info icon that opens a dropdown showing provider details
// and a "Remove from care team" button. Clicking Remove calls disconnectFromProvider
// and redirects the patient back to /dashboard/messages.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { disconnectFromProvider } from "@/app/dashboard/careteam/actions";

type Props = {
  providerId: string;
  fullName: string;
  specialty: string;
  practiceName: string | null;
};

export default function ProviderInfoPanel({ providerId, fullName, specialty, practiceName }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleRemove() {
    setError(null);
    startTransition(async () => {
      const result = await disconnectFromProvider(providerId);
      if (result.error) {
        setError(result.error);
        setConfirming(false);
      } else {
        router.push("/dashboard/messages");
      }
    });
  }

  return (
    <div className="relative">
      <button
        onClick={() => { setOpen((v) => !v); setConfirming(false); setError(null); }}
        className="flex items-center justify-center w-8 h-8 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
        aria-label="Provider information"
      >
        {/* ⓘ icon */}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}
          strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      </button>

      {open && (
        <>
          {/* Click-outside overlay */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => { setOpen(false); setConfirming(false); }}
          />
          <div className="absolute right-0 top-10 z-20 w-64 rounded-2xl border border-gray-100 bg-white p-4 shadow-lg space-y-3">

            {/* Provider details */}
            <div className="space-y-1">
              <p className="text-base font-semibold text-gray-900">{fullName}</p>
              <p className="text-sm text-gray-500">{specialty}</p>
              {practiceName && (
                <p className="text-sm text-gray-400">{practiceName}</p>
              )}
            </div>

            <div className="border-t border-gray-100" />

            {error && (
              <p className="text-sm text-red-600">{error}</p>
            )}

            {!confirming ? (
              <button
                onClick={() => setConfirming(true)}
                className="w-full text-left text-sm text-red-500 hover:text-red-700 font-medium transition-colors"
              >
                Remove from care team
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-gray-600">
                  Are you sure? You won&apos;t receive messages from this provider until you reconnect.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={handleRemove}
                    disabled={isPending}
                    className="flex-1 rounded-lg bg-red-500 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-50 transition-colors"
                  >
                    {isPending ? "Removing…" : "Remove"}
                  </button>
                  <button
                    onClick={() => setConfirming(false)}
                    disabled={isPending}
                    className="flex-1 rounded-lg border border-gray-200 px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
