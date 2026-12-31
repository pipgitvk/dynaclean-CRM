"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Loader2, Check, X, Tag } from "lucide-react";

const CLIENT_TYPE_OPTIONS = [
  { value: "facility", label: "Facilities Management Company" },
  { value: "industry", label: "Industrial Facilities" },
  { value: "commercial", label: "Commercial Buildings" },
  { value: "healthcare", label: "Healthcare Facilities" },
  { value: "institute", label: "Educational Institutions" },
  { value: "govt", label: "Government Facilities" },
  { value: "construction", label: "Construction Company" },
  { value: "society", label: "Society" },
  { value: "dealer", label: "Dealer" },
  { value: "Contractor", label: "Contractor" },
  { value: "Reseller", label: "Reseller" },
  { value: "Municipal", label: "Municipal" },
  { value: "Individual", label: "Individual" },
  { value: "Other", label: "Others" },
];

const LEGACY_LABELS = {
  property: "Property Management Companies",
  transport: "Transportation Companies",
};

function resolveOptionValue(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const match = CLIENT_TYPE_OPTIONS.find(
    (o) => o.value.toLowerCase() === s.toLowerCase()
  );
  return match ? match.value : s;
}

function getClientTypeBadgeClass(raw) {
  const k = String(raw || "").trim().toLowerCase();
  if (k === "dealer") {
    return "bg-violet-100 text-violet-800 border-violet-300";
  }
  if (k === "contractor") {
    return "bg-amber-100 text-amber-800 border-amber-300";
  }
  if (k === "reseller") {
    return "bg-teal-100 text-teal-800 border-teal-300";
  }
  if (k === "municipal") {
    return "bg-cyan-100 text-cyan-800 border-cyan-300";
  }
  if (k === "individual") {
    return "bg-sky-100 text-sky-800 border-sky-300";
  }
  if (k === "govt") {
    return "bg-emerald-100 text-emerald-800 border-emerald-300";
  }
  if (k === "facility") {
    return "bg-indigo-100 text-indigo-800 border-indigo-300";
  }
  if (k === "healthcare") {
    return "bg-rose-100 text-rose-800 border-rose-300";
  }
  if (k === "institute") {
    return "bg-blue-100 text-blue-800 border-blue-300";
  }
  if (k === "construction") {
    return "bg-orange-100 text-orange-800 border-orange-300";
  }
  if (k === "society") {
    return "bg-lime-100 text-lime-800 border-lime-300";
  }
  return "bg-slate-100 text-slate-800 border-slate-300";
}

function formatClientTypeLabel(raw) {
  const s = String(raw || "").trim();
  if (!s) return "-";
  const match = CLIENT_TYPE_OPTIONS.find(
    (o) => o.value.toLowerCase() === s.toLowerCase()
  );
  if (match) return match.label;
  return LEGACY_LABELS[s.toLowerCase()] || s;
}

export default function CustomerClientTypeEditor({
  customerId,
  initialClientType = "",
}) {
  const router = useRouter();
  const normalizedInitial = resolveOptionValue(initialClientType);
  const [editing, setEditing] = useState(!normalizedInitial);
  const [value, setValue] = useState(normalizedInitial);
  const [savedValue, setSavedValue] = useState(normalizedInitial);
  const [saving, setSaving] = useState(false);

  const hasCurrentInOptions =
    !value ||
    CLIENT_TYPE_OPTIONS.some(
      (o) => o.value.toLowerCase() === value.toLowerCase()
    );

  const handleSave = async () => {
    const cleaned = String(value || "").trim();
    if (!cleaned) {
      toast.error("Please select a client type.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/customer/update-client-type", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          clientType: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "Failed to update client type.");
        return;
      }

      setSavedValue(cleaned);
      setValue(cleaned);
      setEditing(false);
      toast.success("Client type updated!");
      router.refresh();
    } catch {
      toast.error("Network error while updating client type.");
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    const parts = String(savedValue || "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) {
      return <span className="text-gray-400">-</span>;
    }
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {parts.map((part) => (
          <span
            key={part}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide shadow-xs ${getClientTypeBadgeClass(part)}`}
          >
            <Tag className="h-3 w-3 shrink-0" />
            <span>{formatClientTypeLabel(part)}</span>
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={saving}
        aria-label="Client Type"
        className="w-52 max-w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
      >
        <option value="">Select Client Type</option>
        {!hasCurrentInOptions && (
          <option value={value}>{formatClientTypeLabel(value)}</option>
        )}
        {CLIENT_TYPE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={handleSave}
        disabled={saving || !value}
        className="sales-theme-btn inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 cursor-pointer whitespace-nowrap"
      >
        {saving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Check className="h-3.5 w-3.5" />
        )}
        {saving ? "Saving..." : "Save"}
      </button>
      {savedValue && (
        <button
          type="button"
          onClick={() => {
            setValue(savedValue);
            setEditing(false);
          }}
          disabled={saving}
          aria-label="Cancel Client Type edit"
          className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
