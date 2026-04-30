"use client";

// AddProviderButton — "+ Add Provider" button that opens a modal with an invite code form.
// On success, refreshes the server component via router.refresh().
// defaultOpen: true when the patient has no providers yet, so the form is pre-opened.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { connectToProvider } from "@/app/dashboard/careteam/actions";

export default function AddProviderButton({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [code, setCode] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function handleOpen() {
    setError(null);
    setSuccessMsg(null);
    setCode("");
    setOpen(true);
  }

  function handleClose() {
    setOpen(false);
    setError(null);
    setSuccessMsg(null);
    setCode("");
  }

  function handleConnect() {
    if (!code.trim()) return;
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await connectToProvider(code);
      if (result.error) {
        setError(result.error);
      } else {
        const name = result.providerName ?? "Your provider";
        setSuccessMsg(`${name} has been added to your care team.`);
        setCode("");
        router.refresh();
        // Auto-close after a short delay
        setTimeout(() => {
          setOpen(false);
          setSuccessMsg(null);
        }, 2000);
      }
    });
  }

  return (
    <>
      <button
        onClick={handleOpen}
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-1.5 text-base font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors shadow-sm"
      >
        <span className="text-lg leading-none">+</span>
        Add Provider
      </button>

      {/* Modal overlay */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">

            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Add a provider</h2>
                <p className="mt-0.5 text-base text-gray-500">
                  Ask your cardiologist or care team for their 6-character invite code.
                </p>
              </div>
              <button
                onClick={handleClose}
                className="text-gray-400 hover:text-gray-600 text-xl leading-none ml-3 shrink-0"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {successMsg ? (
              <p className="rounded-lg bg-emerald-50 px-4 py-3 text-base text-emerald-700">
                {successMsg}
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium uppercase tracking-wide text-gray-400 mb-1.5">
                    Invite code
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. ABC123"
                    maxLength={6}
                    className="w-full rounded-lg border border-gray-200 px-4 py-3 text-base tracking-widest uppercase focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100"
                    onKeyDown={(e) => { if (e.key === "Enter") handleConnect(); }}
                    autoFocus
                  />
                </div>

                {error && (
                  <p className="rounded-lg bg-red-50 px-4 py-3 text-base text-red-600">{error}</p>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={handleConnect}
                    disabled={isPending || code.trim().length !== 6}
                    className="flex-1 rounded-lg bg-rose-500 px-4 py-3 text-base font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50"
                  >
                    {isPending ? "Connecting…" : "Connect"}
                  </button>
                  <button
                    onClick={handleClose}
                    disabled={isPending}
                    className="rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
