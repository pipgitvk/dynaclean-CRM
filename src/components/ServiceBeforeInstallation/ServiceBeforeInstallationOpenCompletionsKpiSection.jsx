"use client";

import { useMemo } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import {
  getOpenCompletionsComplaintKpiCards,
  openCompletionsBucketFromKpiCardId,
  openCompletionsKpiCardIdFromFilter,
} from "@/lib/serviceBeforeInstallationHub";
import ServiceBeforeInstallationKpiCard from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

const OPEN_COMPLETIONS_STRIP_CARD_IDS = [
  "oc-total-registered",
  "oc-pending",
  "oc-planned",
  "oc-completed",
  "oc-pending-customer",
  "oc-pending-spares",
];

const OPEN_COMPLETIONS_CAPTIONS = {
  "oc-total-registered": "Total complaints registered",
  "oc-pending": "Status: PENDING",
  "oc-planned": "Status: PLANNED",
  "oc-completed": "Total completed cases",
  "oc-pending-customer": "Awaiting customer",
  "oc-pending-spares": "Unavailability of spares",
};

/** Open / workflow segments only (not total or completed). */
const PIE_SEGMENTS = [
  { field: "pending_over_48h_no_plan", name: "No follow-up > 48h", color: "#f87171" },
  { field: "pending_for_spares", name: "Pending by us", color: "#f97316" },
  { field: "pending_complaint", name: "Pending", color: "#facc15" },
  { field: "pending_by_customer", name: "Pending by customer", color: "#f472b6" },
  { field: "planned_complaint", name: "Planned", color: "#a78bfa" },
];

function cardHasSettledCount(value) {
  if (value == null || value === "") return false;
  return Number.isFinite(Number(value));
}

export default function ServiceBeforeInstallationOpenCompletionsKpiSection({
  openCompletionsBucket = "total_registered",
  totals = {},
  loading = false,
  onCardSelect,
}) {
  const cards = useMemo(() => {
    const byId = new Map(
      getOpenCompletionsComplaintKpiCards().map((c) => [c.id, c]),
    );
    return OPEN_COMPLETIONS_STRIP_CARD_IDS.map((id) => byId.get(id)).filter(Boolean);
  }, []);
  const activeCardId = openCompletionsKpiCardIdFromFilter(openCompletionsBucket);

  const pieData = useMemo(
    () =>
      PIE_SEGMENTS.map((seg) => ({
        name: seg.name,
        value: Number(totals[seg.field] || 0),
        fill: seg.color,
      })).filter((d) => d.value > 0),
    [totals],
  );

  const pieTotal = pieData.reduce((s, d) => s + d.value, 0);
  const totalComplaintsCount = cardHasSettledCount(totals.total_complaints_registered)
    ? Number(totals.total_complaints_registered)
    : null;

  const renderCard = (card) => {
    const value = totals[card.field];
    const settled = cardHasSettledCount(value);
    const cardLoading = Boolean(loading) && !(settled && Number(value) > 0);
    return (
      <ServiceBeforeInstallationKpiCard
        key={card.id}
        card={{
          ...card,
          countCaption: OPEN_COMPLETIONS_CAPTIONS[card.id] || card.countCaption,
        }}
        total={settled ? Number(value) : null}
        loading={cardLoading}
        active={card.id === activeCardId}
        variant="compact"
        showTrend={false}
        onClick={
          onCardSelect
            ? () => {
                const next = openCompletionsBucketFromKpiCardId(card.id) || "total_registered";
                const current = String(openCompletionsBucket || "total_registered").trim();
                if (next === current) return;
                onCardSelect(next);
              }
            : undefined
        }
      />
    );
  };

  return (
    <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_minmax(17.5rem,26rem)] lg:items-stretch xl:grid-cols-[1fr_minmax(20rem,30rem)]">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(renderCard)}
      </div>

      <div className="flex min-h-[10.5rem] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 shadow-sm sm:p-4 lg:min-h-full">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1">
          <h4 className="text-base font-extrabold text-slate-900">Complaints overview</h4>
          <p className="text-sm font-semibold text-slate-500">
            {pieTotal > 0
              ? `${pieTotal.toLocaleString("en-IN")} in chart`
              : loading
                ? "Loading…"
                : "No data"}
          </p>
        </div>
        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-200 border-t-violet-600" />
          </div>
        ) : pieData.length === 0 ? (
          <p className="flex flex-1 items-center justify-center text-center text-sm text-slate-500">
            No data to chart
          </p>
        ) : (
          <div className="flex min-h-[17rem] flex-1 flex-col sm:min-h-[18.5rem]">
            <div className="flex min-h-[11.5rem] flex-1 items-center justify-center sm:min-h-[13rem]">
              <div className="relative aspect-square h-full max-h-[13.5rem] w-full max-w-[13.5rem]">
                <div
                  className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center text-center"
                  aria-hidden
                >
                  <span className="text-2xl font-extrabold tabular-nums text-slate-900 sm:text-3xl">
                    {totalComplaintsCount != null
                      ? totalComplaintsCount.toLocaleString("en-IN")
                      : pieTotal.toLocaleString("en-IN")}
                  </span>
                  <span className="mt-0.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Total
                  </span>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius="52%"
                      outerRadius="78%"
                      paddingAngle={0}
                      stroke="transparent"
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [
                        Number(value).toLocaleString("en-IN"),
                        name,
                      ]}
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <ul className="mt-auto flex shrink-0 flex-col gap-1.5 border-t border-slate-100 pt-3 pr-1">
              {pieData.map((entry) => (
                <li
                  key={entry.name}
                  className="flex items-center gap-2 text-[13px] font-semibold leading-snug text-slate-800"
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{ backgroundColor: entry.fill }}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    {entry.name} · {entry.value.toLocaleString("en-IN")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}