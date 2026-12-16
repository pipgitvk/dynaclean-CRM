"use client";

import { useMemo } from "react";
import {
  getMachineFollowupDetailKpiCards,
  machineFollowupKpiCardIdFromFilter,
  machineFollowupStaleOnlyFromKpiCardId,
} from "@/lib/serviceBeforeInstallationHub";
import ServiceBeforeInstallationKpiCard from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

function cardHasSettledCount(value) {
  if (value == null || value === "") return false;
  return Number.isFinite(Number(value));
}

export default function ServiceBeforeInstallationMachineFollowupKpiStrip({
  breakdown = {},
  loading = false,
  machineFollowupStaleOnly = "",
  onCardSelect,
}) {
  const cards = useMemo(() => getMachineFollowupDetailKpiCards(), []);
  const activeCardId = machineFollowupKpiCardIdFromFilter(machineFollowupStaleOnly);
  const staleActive = activeCardId === "machine-followup-no-followup-15d";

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
            active={card.id === activeCardId}
            variant="compact"
            showTrend={false}
            onClick={
              onCardSelect
                ? () => {
                    const nextStale = machineFollowupStaleOnlyFromKpiCardId(card.id);
                    const current = String(machineFollowupStaleOnly || "").trim();
                    if (card.id === "machine-followup-no-followup-15d") {
                      if (staleActive) {
                        onCardSelect("");
                        return;
                      }
                      if (nextStale === current) return;
                      onCardSelect(nextStale);
                      return;
                    }
                    if (!staleActive && !current) return;
                    onCardSelect("");
                  }
                : undefined
            }
          />
        );
      })}
    </div>
  );
}