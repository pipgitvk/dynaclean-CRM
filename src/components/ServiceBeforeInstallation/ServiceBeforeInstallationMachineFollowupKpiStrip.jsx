"use client";

import { useMemo } from "react";
import { getMachineFollowupDetailKpiCards } from "@/lib/serviceBeforeInstallationHub";
import ServiceBeforeInstallationKpiCard from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

function cardHasSettledCount(value) {
  if (value == null || value === "") return false;
  return Number.isFinite(Number(value));
}

export default function ServiceBeforeInstallationMachineFollowupKpiStrip({
  breakdown = {},
  loading = false,
}) {
  const cards = useMemo(() => getMachineFollowupDetailKpiCards(), []);

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-3xl lg:gap-4">
      {cards.map((card) => {
        const countKey = card.countKey || "machine_followup";
        const raw = breakdown[countKey];
        const settled = cardHasSettledCount(raw);
        const total = settled ? Number(raw) : loading ? null : 0;
        const cardLoading = Boolean(loading) && !settled;
        return (
          <ServiceBeforeInstallationKpiCard
            key={card.id}
            card={card}
            total={total}
            loading={cardLoading}
            active={countKey === "machine_followup"}
            variant="compact"
            showTrend={false}
          />
        );
      })}
    </div>
  );
}
