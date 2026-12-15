"use client";

import { formatCrmDateOnly } from "@/lib/crmDateFormat";

function formatRecordedAt(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatCommitmentYmd(ymd) {
  if (!ymd) return "—";
  const s = String(ymd).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return formatCrmDateOnly(new Date(`${s}T12:00:00`));
}

/**
 * @param {{ fieldsHistory: object[], commitmentDates?: string[] }} props
 */
export default function ProspectFieldsHistoryPanel({
  fieldsHistory = [],
  commitmentDates = [],
}) {
  const sortedHistory = [...fieldsHistory].filter(Boolean).reverse();
  const dateChips = [...new Set(commitmentDates.filter(Boolean))].sort();

  if (sortedHistory.length === 0 && dateChips.length === 0) return null;

  return (
    <div className="space-y-3">
      {dateChips.length > 0 ? (
        <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-xs font-medium text-slate-600">
            Commitment dates (history)
          </p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {dateChips.map((d) => (
              <li
                key={d}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-800"
              >
                {formatCommitmentYmd(d)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {sortedHistory.length > 0 ? (
        <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-xs font-medium text-slate-600">Fields history</p>
          <ul className="mt-2 space-y-2">
            {sortedHistory.map((entry, i) => (
              <li
                key={`${entry?.recorded_at ?? i}-${i}`}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800"
              >
                <p className="font-medium text-slate-700">
                  {formatRecordedAt(entry?.recorded_at)}
                </p>
                <p className="mt-1">
                  <span className="text-slate-600">Commitment:</span>{" "}
                  {formatCommitmentYmd(entry?.commitment_date)}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap">
                  <span className="text-slate-600">Notes:</span>{" "}
                  {entry?.notes ? String(entry.notes) : "—"}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}