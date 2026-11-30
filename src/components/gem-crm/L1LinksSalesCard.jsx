"use client";

import { useEffect, useState } from "react";
import { Link2 } from "lucide-react";
import SummaryStatCard from "@/components/sales/SummaryStatCard";

export default function L1LinksSalesCard() {
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/sales/l1-links?limit=1", {
          credentials: "include",
          cache: "no-store",
        });
        const json = await res.json();
        if (!cancelled && res.ok && json.success) {
          setCount(Number(json.summary?.count ?? json.pagination?.total ?? 0));
        }
      } catch {
        if (!cancelled) setCount(0);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <SummaryStatCard
      href="/sales-dashboard/l1-links"
      label="L1 Link"
      count={count}
      suffix="Assigned"
      icon={Link2}
      iconWrapClass="bg-violet-600"
      arrowClass="text-violet-600"
      loading={loading}
    />
  );
}