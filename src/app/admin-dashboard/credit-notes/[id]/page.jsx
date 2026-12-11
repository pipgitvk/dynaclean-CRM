"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { INVOICE_LETTERHEAD } from "@/lib/invoiceLetterhead";
import { captureCreditNoteElementAsPdf } from "@/utils/creditNotePdfCapture";
import CreditNoteDocument from "@/components/credit-notes/CreditNoteDocument";

export default function CreditNotePage() {
  const { id } = useParams();
  const router = useRouter();
  const docRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cn, setCn] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/credit-notes/${id}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setCn(json.creditNote);
        } else {
          setError(json.error || "Failed to load credit note");
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const captureAsPdf = async () => captureCreditNoteElementAsPdf(docRef.current);

  // ── Download ────────────────────────────────────────────────────────────
  const handleDownload = async () => {
    if (!cn) return;
    setDownloading(true);
    const toastId = toast.loading("Generating PDF…");
    try {
      const pdf = await captureAsPdf();
      pdf.save(`${cn.credit_note_number || "credit-note"}.pdf`);
      toast.success("PDF downloaded!", { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate PDF", { id: toastId });
    } finally {
      setDownloading(false);
    }
  };

  // ── Save to DB ──────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!cn) return;
    setSaving(true);
    const toastId = toast.loading("Saving…");
    try {
      const res = await fetch(`/api/credit-notes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      const json = await res.json();
      if (json.success) {
        toast.success("Credit note saved!", { id: toastId });
        setCn((prev) => ({ ...prev, is_saved: 1 }));
      } else {
        toast.error(json.error || "Save failed", { id: toastId });
      }
    } catch (err) {
      console.error(err);
      toast.error("Save failed", { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  // ── Download + Save together ────────────────────────────────────────────
  const handleDownloadAndSave = async () => {
    if (!cn) return;
    setDownloading(true);
    setSaving(true);
    const toastId = toast.loading("Saving to database…");
    try {
      // 1. Save to DB first
      const saveRes = await fetch(`/api/credit-notes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
      });
      const saveJson = await saveRes.json();
      if (!saveJson.success) {
        toast.error(saveJson.error || "Save failed", { id: toastId });
        return;
      }
      setCn((prev) => ({ ...prev, is_saved: 1 }));
      toast.loading("Generating PDF…", { id: toastId });

      // 2. Generate and download PDF
      const pdf = await captureAsPdf();
      pdf.save(`${cn.credit_note_number || "credit-note"}.pdf`);
      toast.success("Downloaded & saved!", { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error("Operation failed: " + (err?.message || ""), { id: toastId });
    } finally {
      setDownloading(false);
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500 text-lg animate-pulse">Loading credit note…</div>
      </div>
    );
  }

  if (error || !cn) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <p className="text-red-600 text-lg font-medium">
          {error || "Credit note not found"}
        </p>
        <button
          onClick={() => router.back()}
          className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300 text-sm"
        >
          ← Go Back
        </button>
      </div>
    );
  }

  const company = INVOICE_LETTERHEAD;
  const isBusy = downloading || saving;

  return (
    <>
      {/* ── Toolbar (hidden on print) ──────────────────────────────────── */}
      <div className="print:hidden flex items-center gap-3 px-6 py-3 bg-white border-b sticky top-0 z-10 shadow-sm flex-wrap">
        <button
          onClick={() => router.back()}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50"
        >
          ← Back
        </button>

        <h1 className="font-semibold text-gray-800 flex-1 min-w-0 truncate">
          Credit Note — {cn.credit_note_number}
          {cn.is_saved ? (
            <span className="ml-2 text-xs font-normal text-green-600 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
              ✓ Saved
            </span>
          ) : (
            <span className="ml-2 text-xs font-normal text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
              Not saved
            </span>
          )}
        </h1>

        <div className="flex gap-2">
          {/* Download only */}
          <button
            onClick={handleDownload}
            disabled={isBusy}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {downloading && !saving ? "Generating…" : "Download PDF"}
          </button>

          {/* Download + Save together */}
          <button
            onClick={handleDownloadAndSave}
            disabled={isBusy}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-purple-600 text-white text-sm rounded hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {isBusy ? "Processing…" : "Download & Save"}
          </button>
        </div>
      </div>

      <div className="flex justify-center py-8 px-4 print:py-0 print:px-0 bg-gray-100 print:bg-white min-h-screen">
        <CreditNoteDocument ref={docRef} cn={cn} company={company} />
      </div>
    </>
  );
}
