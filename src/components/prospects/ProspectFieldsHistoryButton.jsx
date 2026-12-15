"use client";

import { useState } from "react";
import { History } from "lucide-react";
import ProspectFieldsHistoryModal from "./ProspectFieldsHistoryModal";

function historyModalTitle(row) {
  const parts = [];
  if (row?.customer_id != null && String(row.customer_id) !== "") {
    parts.push(`Customer ${row.customer_id}`);
  }
  if (row?.quote_number) parts.push(`Quote ${row.quote_number}`);
  if (row?.model) {
    const m = String(row.model).replace(/\s+/g, " ").trim();
    if (m) parts.push(m.length > 40 ? `${m.slice(0, 40)}…` : m);
  }
  return parts.join(" · ");
}

export default function ProspectFieldsHistoryButton({ row }) {
  const [open, setOpen] = useState(false);
  const fieldsHistory = Array.isArray(row?.fields_history)
    ? row.fields_history
    : [];
  const commitmentDates = Array.isArray(row?.commitment_dates)
    ? row.commitment_dates
    : [];

  return (
    <>
      <button
        type="button"
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-300"
        title="Commitment & notes history"
        aria-label="View commitment and notes history"
        onClick={() => setOpen(true)}
      >
        <History className="h-4 w-4" aria-hidden />
      </button>
      <ProspectFieldsHistoryModal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={historyModalTitle(row)}
        fieldsHistory={fieldsHistory}
        commitmentDates={commitmentDates}
      />
    </>
  );
}