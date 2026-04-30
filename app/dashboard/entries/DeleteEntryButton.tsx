"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteCheckIn } from "./actions";

export default function DeleteEntryButton({
  checkInId,
  compact = false,
}: {
  checkInId: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteCheckIn(checkInId);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setConfirmOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        disabled={isPending}
        className={[
          "rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
          compact ? "px-2.5 py-1 text-sm font-medium" : "px-4 py-1.5 text-base font-medium",
        ].join(" ")}
      >
        {isPending ? "Deleting..." : "Delete"}
      </button>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900">Delete check-in?</h3>
            <p className="mt-1 text-base text-gray-600">
              This permanently removes the entry from your timeline and reports.
            </p>
            {error && <p className="mt-2 text-base text-red-600">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={isPending}
                className="rounded-lg border border-gray-200 px-4 py-1.5 text-base text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isPending}
                className="rounded-lg bg-red-600 px-4 py-1.5 text-base font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isPending ? "Deleting..." : "Delete entry"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
