"use client";

// ThreadListClient — interactive thread list for the left column of the Messages layout.
// Uses usePathname() to highlight the currently active thread.

import { usePathname } from "next/navigation";
import Link from "next/link";

type ThreadSummary = {
  providerId: string;
  providerName: string;
  specialty: string;
  lastMessage: string | null;
  lastSentAt: string | null;
  unread: number;
};

export default function ThreadListClient({
  threads,
  hasProviders,
}: {
  threads: ThreadSummary[];
  hasProviders: boolean;
}) {
  const pathname = usePathname();

  if (!hasProviders) {
    return (
      <div className="px-4 py-6 text-center space-y-1">
        <p className="text-base text-gray-400">No providers connected yet.</p>
        <p className="text-sm text-gray-400">
          Use the "+" button above to connect.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-0.5 pb-4">
      {threads.map((thread) => {
        const isActive = pathname === `/dashboard/messages/${thread.providerId}`;
        const timeLabel = thread.lastSentAt
          ? new Date(thread.lastSentAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : null;

        return (
          <Link
            key={thread.providerId}
            href={`/dashboard/messages/${thread.providerId}`}
            className={`flex items-start justify-between gap-2 px-4 py-3.5 rounded-xl transition-colors ${
              isActive
                ? "bg-rose-50 border border-rose-100"
                : "hover:bg-gray-50 border border-transparent"
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <p
                  className={`text-base font-semibold truncate ${
                    isActive ? "text-rose-700" : "text-gray-900"
                  }`}
                >
                  {thread.providerName}
                </p>
                {thread.unread > 0 && (
                  <span className="shrink-0 rounded-full bg-rose-500 px-2 py-0.5 text-sm font-medium text-white">
                    {thread.unread}
                  </span>
                )}
              </div>
              {thread.specialty && (
                <p className="text-sm text-gray-400 truncate">{thread.specialty}</p>
              )}
              {thread.lastMessage ? (
                <p className="text-sm text-gray-500 truncate max-w-[180px]">
                  {thread.lastMessage}
                </p>
              ) : (
                <p className="text-sm text-gray-400 italic">No messages yet</p>
              )}
            </div>
            {timeLabel && (
              <span className="shrink-0 text-sm text-gray-400 mt-0.5">{timeLabel}</span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
