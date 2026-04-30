"use client";

// ConditionEditor — inline condition selector for the Health Profile tab.
// Shows the current condition with an Edit button that opens a dropdown.

import { useState, useTransition } from "react";
import { CONDITIONS } from "@/lib/types";
import { saveCondition } from "./actions";

export default function ConditionEditor({ condition }: { condition: string }) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(condition);
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function handleSave() {
    startTransition(async () => {
      await saveCondition(selected);
      setSaved(true);
      setEditing(false);
      setTimeout(() => setSaved(false), 3000);
    });
  }

  function handleCancel() {
    setSelected(condition);
    setEditing(false);
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-3">
        <span className="text-lg text-gray-800">{condition || "—"}</span>
        <button
          onClick={() => setEditing(true)}
          className="text-sm text-rose-600 hover:text-rose-700 font-medium transition-colors"
        >
          Edit
        </button>
        {saved && <span className="text-sm text-emerald-600">Saved</span>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <select
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        className="w-full rounded-lg border border-gray-200 bg-white px-4 py-3 text-base focus:border-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-100"
      >
        {CONDITIONS.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>
      <div className="flex gap-2">
        <button
          onClick={handleSave}
          disabled={isPending || selected === condition}
          className="rounded-lg bg-rose-500 px-4 py-3 text-base font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
        <button
          onClick={handleCancel}
          disabled={isPending}
          className="rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-600 hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
