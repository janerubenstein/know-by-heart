"use client";

// CopyInviteCode — copies the invite code to clipboard with visual feedback.

import { useState } from "react";

export default function CopyInviteCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      onClick={handleCopy}
      className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-3 text-lg font-medium text-rose-600 hover:bg-rose-100 transition-colors"
    >
      {copied ? "Copied!" : "Copy code"}
    </button>
  );
}
