"use client";

import { useMemo } from "react";
import { getMachineFollowupDetailKpiCards } from "@/lib/serviceBeforeInstallationHub";
import ServiceBeforeInstallationKpiCard from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

function cardHasSettledCount(value) {
  if (value == null || value === "") return false;
  return Number.isFinite(Number(value));
}

export default function ServiceBeforeInstallationMachineFollowupKpiStrip({
  total = null,
  loading = false,
}) {
  const cards = useMemo(() => getMachineFollowupDetailKpiCards(), []);

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:max-w-md sm:grid-cols-1 lg:gap-4">
      {cards.map((card) => {
        const settled = cardHasSettledCount(total);
        const cardLoading = Boolean(loading) && !(settled && Number(total) > 0);
        return (
          <ServiceBeforeInstallationKpiCard
            key={card.id}
            card={card}
            total={settled ? Number(total) : null}
            loading={cardLoading}
            active
            variant="compact"
            showTrend={false}
          />
        );
      })}
    </div>
  );
}
