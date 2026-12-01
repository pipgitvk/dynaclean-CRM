"use client";

import { Eye, FileText, X } from "lucide-react";
import { openBidDocumentUrl, parseBidDocuments } from "@/lib/bidDocuments";

export default function GemBidDocumentsModal({ bid, onClose }) {
  if (!bid) return null;

  const docs = parseBidDocuments(bid.bid_documents || bid.bid_document);
  const title = bid.bid_number?.trim() || bid.gem_bid_no?.trim() || `Bid #${bid.bid_id}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal>
      <button type="button" className="absolute inset-0 bg-slate-900/50" aria-label="Close" onClick={onClose} />
      <div className="relative flex max-h-[min(85vh,560px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Bid documents</h2>
            <p className="mt-0.5 text-sm text-slate-500">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {docs.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No documents uploaded.</p>
          ) : (
            <ul className="space-y-2">
              {docs.map((doc, index) => (
                <li
                  key={`${doc.url}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2 text-slate-800">
                    <FileText className="h-4 w-4 shrink-0 text-violet-600" />
                    <span className="truncate" title={doc.name}>
                      {doc.name}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => openBidDocumentUrl(doc.url)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}