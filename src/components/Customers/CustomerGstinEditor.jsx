"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Loader2, Pencil, Search, X, CheckCircle2 } from "lucide-react";

export default function CustomerGstinEditor({
  customerId,
  initialGstin = "",
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(!String(initialGstin || "").trim());
  const [gstin, setGstin] = useState(String(initialGstin || "").trim().toUpperCase());
  const [loading, setLoading] = useState(false);

  const handleFetchAndSave = async () => {
    const cleaned = String(gstin || "").trim().toUpperCase();
    if (!/^[0-9A-Z]{15}$/.test(cleaned)) {
      toast.error("Please enter a valid 15-character GSTIN.");
      return;
    }

    setLoading(true);
    try {
      const lookupRes = await fetch(
        `/api/gstin-lookup?gstin=${encodeURIComponent(cleaned)}`
      );
      const lookupData = await lookupRes.json();
      if (!lookupRes.ok || !lookupData?.success) {
        toast.error(lookupData?.error || "Could not fetch GSTIN details.");
        return;
      }

      const saveRes = await fetch("/api/customer/update-gstin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          gstin: lookupData.gstin || cleaned,
          company_name: lookupData.company_name || "",
          registered_address: lookupData.registered_address || "",
          registration_date: lookupData.registration_date || "",
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok || !saveData?.success) {
        toast.error(saveData?.error || "Failed to save GSTIN details.");
        return;
      }

      setGstin(lookupData.gstin || cleaned);
      setEditing(false);
      toast.success(
        lookupData.test
          ? "Sample GSTIN fetched & saved!"
          : "GSTIN verified, company details updated!"
      );
      router.refresh();
    } catch {
      toast.error("Network error while updating GSTIN.");
    } finally {
      setLoading(false);
    }
  };

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-gray-900 tabular-nums">
          {gstin || "-"}
        </span>
        {gstin && (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        )}
        <button
          type="button"
          onClick={() => setEditing(true)}
          title="Edit GSTIN & fetch details"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Pencil className="h-3 w-3" />
          Edit
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        value={gstin}
        onChange={(e) => setGstin(e.target.value.toUpperCase())}
        maxLength={15}
        placeholder="Enter 15-char GSTIN"
        disabled={loading}
        className="w-48 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm uppercase focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
      />
      <button
        type="button"
        onClick={handleFetchAndSave}
        disabled={loading}
        className="sales-theme-btn inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 cursor-pointer whitespace-nowrap"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Search className="h-3.5 w-3.5" />
        )}
        {loading ? "Fetching..." : "Fetch & Save"}
      </button>
      {initialGstin && String(initialGstin).trim() && (
        <button
          type="button"
          onClick={() => {
            setGstin(String(initialGstin).trim().toUpperCase());
            setEditing(false);
          }}
          disabled={loading}
          aria-label="Cancel GSTIN edit"
          className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
