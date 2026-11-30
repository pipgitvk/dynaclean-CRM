import { Loader2 } from "lucide-react";

const THEMES = {
  emerald: {
    section: "border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-white",
    title: "text-emerald-800/80",
    tableHead: "bg-emerald-50/80 text-emerald-900/70",
    count: "text-emerald-800",
    totalRow: "bg-emerald-600 text-white",
    spinner: "text-emerald-600",
  },
  rose: {
    section: "border-rose-200/80 bg-gradient-to-br from-rose-50/90 via-white to-white",
    title: "text-rose-800/80",
    tableHead: "bg-rose-50/80 text-rose-900/70",
    count: "text-rose-800",
    totalRow: "bg-rose-600 text-white",
    spinner: "text-rose-600",
  },
};

export default function LeadsReassignAssignedToBreakdownCards({
  assignedFrom,
  rows,
  loading,
  theme = "emerald",
  compact = false,
  className = "",
}) {
  const t = THEMES[theme] || THEMES.emerald;
  const total = rows.reduce((sum, r) => sum + (Number(r.count) || 0), 0);

  const sectionPad = compact ? "p-3 sm:p-3.5" : "p-4 sm:p-5";
  const sectionWidth = compact ? "w-full max-w-[17.5rem] sm:max-w-xs" : "w-full";

  return (
    <section
      className={`rounded-xl border shadow-sm ${sectionPad} ${sectionWidth} ${t.section} ${className}`.trim()}
    >
      <h2 className={`text-[11px] font-bold uppercase tracking-wide ${t.title}`}>
        Leads per assignee
      </h2>
      {compact ? null : (
        <p className="mt-1 text-sm text-slate-600">
          {assignedFrom ? (
            <>
              From <span className="font-semibold text-slate-900">{assignedFrom}</span> — reassigned to
              each sales rep (matches filters above).
            </>
          ) : (
            <>Reassigned <span className="font-semibold text-slate-900">assigned to</span> per rep for
            your current filters.</>
          )}
        </p>
      )}
      {loading ? (
        <div className={`mt-3 flex justify-center ${compact ? "py-5" : "py-8"}`}>
          <Loader2 className={`h-7 w-7 animate-spin ${t.spinner}`} aria-hidden />
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-4 py-6 text-center text-sm text-slate-500">
          No reassignments match the current filters.
        </p>
      ) : (
        <div className="mt-3 overflow-hidden rounded-lg border border-slate-200/80 bg-white">
          <table className={`w-full text-left ${compact ? "text-xs" : "text-sm"}`}>
            <thead className={`font-bold uppercase tracking-wide ${compact ? "text-[10px]" : "text-xs"} ${t.tableHead}`}>
              <tr>
                <th className={`w-8 tabular-nums ${compact ? "px-2 py-2" : "w-12 px-4 py-3"}`}>#</th>
                <th className={compact ? "px-2 py-2" : "px-4 py-3"}>Assigned to</th>
                <th className={`text-right ${compact ? "px-2 py-2" : "px-4 py-3"}`}>Leads</th>
                {!compact ? (
                  <th className="hidden px-4 py-3 text-right sm:table-cell">Share</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ rep, count }, idx) => {
                const n = Number(count) || 0;
                const pct = total > 0 ? Math.round((n / total) * 1000) / 10 : 0;
                const cell = compact ? "px-2 py-1.5" : "px-4 py-3";
                return (
                  <tr key={rep} className="hover:bg-slate-50/80">
                    <td className={`whitespace-nowrap tabular-nums text-slate-500 ${cell}`}>{idx + 1}</td>
                    <td className={`max-w-[7rem] truncate font-semibold text-slate-900 ${cell}`} title={rep}>
                      {rep}
                    </td>
                    <td
                      className={`whitespace-nowrap text-right font-bold tabular-nums ${compact ? "text-sm" : "text-base"} ${t.count} ${cell}`}
                    >
                      {n.toLocaleString("en-IN")}
                    </td>
                    {!compact ? (
                      <td className={`hidden whitespace-nowrap text-right tabular-nums text-slate-600 sm:table-cell ${cell}`}>
                        {pct}%
                      </td>
                    ) : null}
                  </tr>
                );
              })}
              <tr className={t.totalRow}>
                <td className={compact ? "px-2 py-1.5" : "px-4 py-3"} colSpan={2}>
                  <span className={`font-bold uppercase tracking-wide opacity-90 ${compact ? "text-[10px]" : "text-xs"}`}>
                    Total
                  </span>
                </td>
                <td
                  className={`whitespace-nowrap text-right font-bold tabular-nums ${compact ? "px-2 py-1.5 text-sm" : "px-4 py-3 text-base"}`}
                >
                  {total.toLocaleString("en-IN")}
                </td>
                {!compact ? (
                  <td className="hidden px-4 py-3 text-right text-sm font-semibold sm:table-cell">100%</td>
                ) : null}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}