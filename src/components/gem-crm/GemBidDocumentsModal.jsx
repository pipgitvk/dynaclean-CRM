"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, FileText, Loader2, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import GemBidDocumentUploadField from "@/components/gem-crm/GemBidDocumentUploadField";
import { openBidDocumentUrl, parseBidDocuments } from "@/lib/bidDocuments";

function collectBidDocumentsForDisplay(bid) {
  if (!bid) return [];
  const out = [];
  const push = (value, prefix) => {
    parseBidDocuments(value).forEach((d) => {
      out.push({
        ...d,
        name: prefix ? `${prefix}: ${d.name}` : d.name,
      });
    });
  };
  push(bid.bid_documents || bid.bid_document);
  push(bid.product_upload_document, "Product upload");
  push(bid.document_prepared_document, "Prepared document");
  return out;
}

export default function GemBidDocumentsModal({ bid, onClose, onBidUpdated, allowUpload = true }) {
  const [pendingFiles, setPendingFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [bidDocJson, setBidDocJson] = useState(null);

  useEffect(() => {
    setBidDocJson(bid?.bid_document ?? bid?.bid_documents ?? null);
    setPendingFiles([]);
  }, [bid?.bid_id, bid?.bid_document, bid?.bid_documents]);

  const displayBid = useMemo(() => {
    if (!bid) return null;
    return { ...bid, bid_document: bidDocJson ?? bid.bid_document };
  }, [bid, bidDocJson]);

  const docs = useMemo(() => collectBidDocumentsForDisplay(displayBid), [displayBid]);

  if (!bid) return null;

  const title = bid.bid_number?.trim() || bid.gem_bid_no?.trim() || `Bid #${bid.bid_id}`;

  const refreshBidDocument = useCallback(async () => {
    const res = await fetch(`/api/gem-crm/bids/${bid.bid_id}`, { credentials: "include" });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.error || "Failed to refresh");
    const row = json.data;
    setBidDocJson(row.bid_document);
    onBidUpdated?.({ ...bid, ...row });
    return row;
  }, [bid, onBidUpdated]);

  const handleUpload = async () => {
    if (!pendingFiles.length) {
      toast.error("Select at least one file to upload");
      return;
    }
    try {
      setUploading(true);
      const existing = parseBidDocuments(bidDocJson ?? bid.bid_document);
      const fd = new FormData();
      fd.append("keep_bid_documents", JSON.stringify(existing));
      pendingFiles.forEach((file) => fd.append("bid_document", file));

      const res = await fetch(`/api/gem-crm/bids/${bid.bid_id}`, {
        method: "PUT",
        credentials: "include",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Upload failed");

      toast.success("Document(s) uploaded");
      setPendingFiles([]);
      await refreshBidDocument();
    } catch (e) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal>
      <button type="button" className="absolute inset-0 bg-slate-900/50" aria-label="Close" onClick={onClose} />
      <div className="relative flex max-h-[min(88vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Upload className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-slate-900">Bid documents</h2>
              <p className="mt-0.5 truncate text-sm text-slate-500">{title}</p>
            </div>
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

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {allowUpload ? (
            <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
              <div className="min-w-0 flex-1">
                <GemBidDocumentUploadField
                  bare
                  compact
                  pendingFiles={pendingFiles}
                  onPendingFilesChange={setPendingFiles}
                />
              </div>
              <button
                type="button"
                onClick={handleUpload}
                disabled={uploading || pendingFiles.length === 0}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                {uploading ? "…" : "Save"}
              </button>
            </div>
          ) : null}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Saved files ({docs.length})
            </p>
            {docs.length === 0 ? (
              <p className="py-3 text-center text-xs text-slate-500">No documents yet.</p>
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