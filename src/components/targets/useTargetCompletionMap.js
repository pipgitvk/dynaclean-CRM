"use client";

import { useEffect, useMemo, useState } from "react";

/**
 * Loads /api/target-completion for each target row in the applied filter range.
 * @returns {Record<string, object>} keyed by target id
 */
export function useTargetCompletionMap(rows, dateFrom, dateTo) {
  const [completionByTargetId, setCompletionByTargetId] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fingerprint = useMemo(
    () =>
      `${dateFrom}|${dateTo}|` +
      rows
        .map(
          (r) =>
            `${r.id}:${r.target}:${r.target_start_date}:${r.target_end_date}:${r.username}`,
        )
        .join("|"),
    [rows, dateFrom, dateTo],
  );

  useEffect(() => {
    if (!rows.length || !dateFrom || !dateTo) {
      setCompletionByTargetId({});
      setError(null);
      return;
    }

    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const settled = await Promise.allSettled(
          rows.map((row) => {
            const params = new URLSearchParams({
              targetId: String(row.id),
              startDate: dateFrom,
              endDate: dateTo,
            });
            return fetch(`/api/target-completion?${params.toString()}`).then(
              (res) => {
                if (!res.ok) throw new Error("Failed to load");
                return res.json();
              },
            );
          }),
        );

        const map = {};
        rows.forEach((row, i) => {
          const s = settled[i];
          if (s.status === "fulfilled" && row.id != null) {
            map[String(row.id)] = s.value;
          }
        });

        if (!cancelled) setCompletionByTargetId(map);

        const failed = settled.filter((s) => s.status === "rejected").length;
        if (failed && !cancelled) {
          setError(`${failed} row(s) could not load order / incentive data.`);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e.message || "Could not load completion data.");
          setCompletionByTargetId({});
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [fingerprint, rows, dateFrom, dateTo]);

  return { completionByTargetId, loading, error };
}