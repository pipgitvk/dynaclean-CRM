"use client";

import { ArrowUpRight, ExternalLink } from "lucide-react";
import CustomerWhatsAppLink from "@/components/Customers/CustomerWhatsAppLink";
import { buildWhatsAppChatUrl } from "@/lib/whatsappChatUrl";

/**
 * Header search & TL customers search: new tab + full-page View (no iframe popup).
 */
export default function CustomerSearchResultActions({
  viewHref,
  onView,
  phone,
  salesThemeView = false,
}) {
  if (salesThemeView) {
    const waHref = phone ? buildWhatsAppChatUrl(phone) : null;
    return (
      <div className="flex w-full items-center gap-2">
        {waHref ? (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-white px-4 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 hover:border-emerald-300"
            title="Open WhatsApp chat"
          >
            WhatsApp
          </a>
        ) : null}
        <a
          href={viewHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:border-slate-300"
          title="Open in new tab"
          aria-label="Open customer in new tab"
        >
          <ArrowUpRight size={15} />
        </a>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onView?.();
          }}
          className="inline-flex h-9 flex-1 items-center justify-center rounded-lg px-4 text-xs font-bold text-white shadow-2xs transition hover:opacity-90"
          style={{
            backgroundColor: "var(--st-accent, #2563eb)",
          }}
        >
          View
        </button>
      </div>
    );
  }

  return (
    <div className="grid w-full grid-cols-3 items-center gap-1 px-5">
      <div className="flex justify-start pl-2">
        {phone ? (
          <span onClick={(e) => e.stopPropagation()} role="presentation">
            <CustomerWhatsAppLink phone={phone} />
          </span>
        ) : null}
      </div>
      <div className="flex justify-center">
        <a
          href={viewHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center justify-center rounded-md border border-gray-200 bg-white p-2 text-gray-600 shadow-sm hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200"
          title="Open in new tab"
          aria-label="Open customer in new tab"
        >
          <ExternalLink size={16} />
        </a>
      </div>
      <div className="flex justify-end pr-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onView?.();
          }}
          className="text-xs font-medium px-3 py-1.5 bg-blue-600 text-white rounded-md shadow-sm hover:bg-blue-700"
        >
          View
        </button>
      </div>
    </div>
  );
}
