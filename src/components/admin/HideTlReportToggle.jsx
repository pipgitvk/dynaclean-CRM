"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Eye, EyeOff, Loader2 } from "lucide-react";

export default function HideTlReportToggle({ initialHidden = false }) {
  const [hidden, setHidden] = useState(Boolean(initialHidden));
  const [saving, setSaving] = useState(false);

  const handleToggle = async () => {
    const next = !hidden;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/tl-report-visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hideTlReport: next }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "Failed to update TL Report setting.");
        return;
      }
      setHidden(Boolean(data.hideTlReport));
      toast.success(
        data.hideTlReport
          ? "TL Report hidden from Sales dashboard!"
          : "TL Report visible on Sales dashboard!"
      );
    } catch {
      toast.error("Network error while updating setting.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={saving}
      role="switch"
      aria-checked={hidden}
      title="When ON, TL Report will be hidden for Sales users"
      className={`inline-flex items-center gap-2.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition cursor-pointer disabled:opacity-60 ${
        hidden
          ? "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {saving ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
      ) : hidden ? (
        <EyeOff className="h-4 w-4 text-rose-600 shrink-0" />
      ) : (
        <Eye className="h-4 w-4 text-emerald-600 shrink-0" />
      )}
      <span className="whitespace-nowrap">Hide TL Report</span>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          hidden ? "bg-rose-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            hidden ? "translate-x-4.5" : "translate-x-1"
          }`}
        />
      </span>
      <span
        className={`text-xs font-bold uppercase ${
          hidden ? "text-rose-700" : "text-slate-500"
        }`}
      >
        {hidden ? "ON" : "OFF"}
      </span>
    </button>
  );
}
