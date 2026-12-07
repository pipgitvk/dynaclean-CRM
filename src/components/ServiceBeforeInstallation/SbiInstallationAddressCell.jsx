"use client";

import { useState } from "react";
import { History } from "lucide-react";
import { rowHasRelocationDetails } from "@/lib/serviceBeforeInstallationWpList";
import { SbiRelocationHistoryModal } from "@/components/ServiceBeforeInstallation/SbiRelocationHistoryModal";

export function SbiInstallationAddressCell({ row, showRelocationHistoryIcon = true }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const delivery = String(row?.delivery_address ?? "").trim();
  const showHistoryIcon = showRelocationHistoryIcon && rowHasRelocationDetails(row);

  if (!delivery && !showHistoryIcon) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <>
      <div className="space-y-1.5">
        {delivery ? (
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
              Delivery
            </div>
            <div className="whitespace-pre-wrap break-words text-slate-800">{delivery}</div>
          </div>
        ) : null}
        {showHistoryIcon ? (
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-violet-200 bg-violet-50 text-violet-700 transition-colors hover:border-violet-300 hover:bg-violet-100 hover:text-violet-900"
            aria-label={`View site contact relocation history for ${row?.serial_number || "serial"}`}
            title="Latest confirmed site contact"
          >
            <History className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </div>
      <SbiRelocationHistoryModal row={row} open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </>
  );
}