"use client";

// MessageThread — renders a message thread and a send form.
// Used by both the patient and provider message pages.
//
// Layout: flex column that fills its parent height.
//   - Message list: flex-1, scrolls vertically, holds the conversation.
//   - Send form: shrink-0, always visible at the bottom.

import { useState, useTransition, useRef, useEffect } from "react";
import type { Message } from "@/lib/types";

function formatTime(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const isToday =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();

  if (isToday) {
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
    " · " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export default function MessageThread({
  messages,
  currentUserId,
  recipientId,
  onSend,
}: {
  messages: Message[];
  currentUserId: string;
  recipientId: string;
  onSend: (content: string) => Promise<{ error?: string }>;
}) {
  const [content, setContent] = useState("");
  const [isPending, startTransition] = useTransition();
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom when messages change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function handleSend() {
    const text = content.trim();
    if (!text) return;
    setSendError(null);
    startTransition(async () => {
      const result = await onSend(text);
      if (result?.error) {
        setSendError(result.error);
      } else {
        setContent("");
      }
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  // Suppress unused-variable warning — recipientId reserved for future read receipts
  void recipientId;

  return (
    <div className="flex flex-col h-full">

      {/* ── Message list — scrollable, fills all space above the send bar ── */}
      {messages.length === 0 ? (
        // Empty state: vertically and horizontally centered in the message area
        <div className="flex-1 flex items-center justify-center">
          <p className="text-center text-base text-gray-400 px-4">
            No messages yet. Send the first one below.
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 py-4 px-1">
          {messages.map((msg) => {
            const isOwn = msg.sender_user_id === currentUserId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-0.5 ${isOwn ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-lg ${
                    isOwn
                      ? "bg-rose-500 text-white rounded-br-sm"
                      : "bg-gray-100 text-gray-800 rounded-bl-sm"
                  }`}
                >
                  {msg.content}
                </div>
                <span className="text-sm text-gray-400 px-1">
                  {formatTime(msg.sent_at)}
                  {isOwn && msg.read_at && (
                    <span className="ml-1.5 text-gray-300">· Read</span>
                  )}
                </span>
              </div>
            );
          })}
          {/* Sentinel for auto-scroll to latest message */}
          <div ref={bottomRef} />
        </div>
      )}

      {/* ── Send form — pinned to the bottom of the pane ── */}
      <div className="border-t border-gray-100 pt-4 space-y-2 shrink-0">
        {sendError && (
          <p className="text-sm text-red-600">{sendError}</p>
        )}
        <div className="flex gap-2 items-end">
          <textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message… (Enter to send)"
            className="flex-1 rounded-xl border border-gray-200 px-4 py-3 text-base text-gray-900 resize-none focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
          />
          <button
            onClick={handleSend}
            disabled={isPending || !content.trim()}
            className="rounded-xl bg-rose-500 px-4 py-3 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:bg-gray-200 disabled:text-gray-400 shrink-0"
          >
            {isPending ? "…" : "Send"}
          </button>
        </div>
      </div>

    </div>
  );
}
