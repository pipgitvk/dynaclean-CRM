"use client";

import { useMemo } from "react";
import {
  INCOMPLETE_SERVICE_REPORTS_HUB_KPI_CARDS,
  incompleteServiceReportsBucketFromKpiCardId,
  incompleteServiceReportsKpiCardIdFromFilter,
} from "@/lib/incompleteServiceReportsHub";
import ServiceBeforeInstallationKpiCard from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

function cardHasCount(value) {
  return value != null && value !== "" && Number.isFinite(Number(value));
}

export default function ServiceBeforeInstallationIncompleteReportsKpiSection({
  incompleteServiceReportsBucket = "not_completed",
  totals = {},
  loading = false,
  onCardSelect,
}) {
  const cards = useMemo(() => INCOMPLETE_SERVICE_REPORTS_HUB_KPI_CARDS, []);
  const activeCardId = incompleteServiceReportsKpiCardIdFromFilter(incompleteServiceReportsBucket);

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {cards.map((card) => {
        const value = totals[card.field];
        const settled = cardHasCount(value);
        const cardLoading = Boolean(loading) && !settled;
        const bucket = incompleteServiceReportsBucketFromKpiCardId(card.id);
        return (
          <ServiceBeforeInstallationKpiCard
            key={card.id}
            card={{ ...card, href: null }}
            total={settled ? Number(value) : null}
            changePct={null}
            loading={cardLoading}
            showTrend={false}
            variant="compact"
            active={activeCardId === card.id}
            onClick={
              onCardSelect && bucket
                ? () => onCardSelect(bucket)
                : undefined
            }
          />
        );
      })}
    </div>
  );
}