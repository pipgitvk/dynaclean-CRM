"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";
import {
  buildIncentiveCalculationLines,
  formatInrWhole,
} from "@/lib/salesTargetIncentive";

function IncentiveDetailPopover({ open, anchorRef, onClose, lines }) {
  const panelRef = useRef(null);

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const r = anchor.getBoundingClientRect();
    const w = panel.offsetWidth || 288;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    let top = r.bottom + 8;
    const maxTop = window.innerHeight - panel.offsetHeight - 8;
    if (top > maxTop && r.top > panel.offsetHeight + 16) {
      top = r.top - panel.offsetHeight - 8;
    }
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }, [anchorRef]);

  useEffect(() => {
    if (!open) return;
    reposition();
    const onResize = () => reposition();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [open, reposition, lines]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    const onDown = (e) => {
      const panel = panelRef.current;
      const anchor = anchorRef.current;
      if (
        panel?.contains(e.target) ||
        anchor?.contains(e.target)
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, onClose, anchorRef]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[199]" aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        className="fixed z-[200] w-[min(20rem,calc(100vw-1rem))] rounded-lg border border-gray-200 bg-white p-3 text-left shadow-xl"
        style={{ left: 0, top: 0 }}
      >
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
          Incentive calculation
        </p>
        <div className="space-y-1 text-[11px] leading-snug text-gray-700">
          {lines.map((line) => (
            <div key={line.label}>
              <span className="font-semibold text-gray-600">{line.label}: </span>
              <span
                className={
                  line.emphasis === "ok"
                    ? "font-semibold text-emerald-800"
                    : line.emphasis === "muted"
                      ? "font-medium text-gray-500"
                      : "text-gray-800"
                }
              >
                {line.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>,
    document.body,
  );
}

export default function TargetIncentiveBreakdown({
  completion,
  loading,
  compact = false,
}) {
  const infoBtnRef = useRef(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const infoId = useId();

  if (loading) {
    return <span className="text-gray-400">…</span>;
  }
  if (!completion) {
    return <span className="text-gray-400">—</span>;
  }

  const achieved = Number(completion.completed_amount) || 0;
  const built = buildIncentiveCalculationLines(completion);
  if (!built) return <span className="text-gray-400">—</span>;

  const { lines, eligible, incentive } = built;

  const achievedLabel = formatInrWhole(achieved);

  if (compact) {
    return (
      <span className="inline-flex flex-col items-center gap-0.5">
        <span className="font-semibold text-gray-900">{achievedLabel}</span>
        {eligible ? (
          <span className="text-xs font-semibold text-emerald-700">
            {formatInrWhole(incentive)}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    <div className="relative mx-auto flex max-w-[14rem] flex-col items-center gap-1 text-center">
      <div className="inline-flex items-center justify-center gap-1.5">
        <span className="text-sm font-bold tabular-nums text-gray-900">{achievedLabel}</span>
        {eligible ? (
          <button
            ref={infoBtnRef}
            type="button"
            id={infoId}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            aria-label="Show incentive calculation details"
            aria-expanded={infoOpen}
            aria-haspopup="dialog"
            onClick={() => setInfoOpen((v) => !v)}
          >
            <Info className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
      {eligible ? (
        <p className="text-xs font-semibold tabular-nums text-emerald-700">
          Incentive: {formatInrWhole(incentive)}
        </p>
      ) : null}
      {eligible ? (
        <IncentiveDetailPopover
          open={infoOpen}
          anchorRef={infoBtnRef}
          onClose={() => setInfoOpen(false)}
          lines={lines}
        />
      ) : null}
    </div>
  );
}