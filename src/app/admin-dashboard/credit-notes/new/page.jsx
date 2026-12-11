"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { INVOICE_LETTERHEAD } from "@/lib/invoiceLetterhead";
import { captureCreditNoteElementAsPdf } from "@/utils/creditNotePdfCapture";
import CreditNoteDocument from "@/components/credit-notes/CreditNoteDocument";

export default function CreditNoteNewPage() {
  const router = useRouter();
  const docRef = useRef(null);

  const [cn, setCn] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedCnNumber, setSavedCnNumber] = useState("");

  // Load draft from sessionStorage
  useEffect(() => {
    const raw = sessionStorage.getItem("creditNoteDraft");
    const returnTo =
      sessionStorage.getItem("creditNoteReturnPath") || "/admin-dashboard/order";
    if (!raw) {
      toast.error("No draft found. Please initiate a return first.");
      router.replace(returnTo);
      return;
    }
    try {
      setCn(JSON.parse(raw));
    } catch {
      toast.error("Invalid draft data.");
      router.replace(returnTo);
    }
  }, []);

  const captureAsPdf = async () => captureCreditNoteElementAsPdf(docRef.current);

  // ── Download & Save ─────────────────────────────────────────────────────
  const handleDownloadAndSave = async () => {
    if (!cn) return;
    setDownloading(true);
    const toastId = toast.loading("Saving to database…");
    try {
      // 1. Save to DB
      const saveRes = await fetch("/api/credit-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cn),
      });
      const saveJson = await saveRes.json();
      if (!saveJson.success) {
        toast.error(saveJson.error || "Save failed", { id: toastId });
        return;
      }
      const cnNumber = saveJson.credit_note_number;
      setSaved(true);
      setSavedCnNumber(cnNumber);
      // Clear draft
      sessionStorage.removeItem("creditNoteDraft");
      toast.loading("Generating PDF…", { id: toastId });

      // 2. Download PDF
      const pdf = await captureAsPdf();
      pdf.save(`${cnNumber || "credit-note"}.pdf`);
      toast.success(`Saved as ${cnNumber} & downloaded!`, { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error("Failed: " + (err?.message || ""), { id: toastId });
    } finally {
      setDownloading(false);
    }
  };

  // ── Download only (no save) ─────────────────────────────────────────────
  const handleDownloadOnly = async () => {
    if (!cn) return;
    setDownloading(true);
    const toastId = toast.loading("Generating PDF…");
    try {
      const pdf = await captureAsPdf();
      pdf.save(`credit-note-draft.pdf`);
      toast.success("PDF downloaded (not saved to DB)", { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate PDF", { id: toastId });
    } finally {
      setDownloading(false);
    }
  };

  if (!cn) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500 animate-pulse">Loading…</div>
      </div>
    );
  }

  const company = INVOICE_LETTERHEAD;

  return (
    <>
      {/* ── Toolbar ──────────────────────────────────────────────────────── */}
      <div className="print:hidden flex items-center gap-3 px-6 py-3 bg-white border-b sticky top-0 z-10 shadow-sm flex-wrap">
        <button
          onClick={() => router.back()}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50"
        >
          ← Back
        </button>

        <h1 className="font-semibold text-gray-800 flex-1 min-w-0 truncate">
          Credit Note Preview
          {saved ? (
            <span className="ml-2 text-xs font-normal text-green-600 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
              ✓ Saved as {savedCnNumber}
            </span>
          ) : (
            <span className="ml-2 text-xs font-normal text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
              Draft — not saved yet
            </span>
          )}
        </h1>

        <div className="flex gap-2">
          {/* Download only */}
          <button
            onClick={handleDownloadOnly}
            disabled={downloading}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {downloading ? "Generating…" : "Download PDF"}
          </button>

          {/* Download + Save */}
          <button
            onClick={handleDownloadAndSave}
            disabled={downloading || saved}
            title={saved ? "Already saved" : "Save to database and download PDF"}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-purple-600 text-white text-sm rounded hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {downloading ? "Processing…" : saved ? "Saved ✓" : "Download & Save"}
          </button>
        </div>
      </div>

      <div className="flex justify-center py-8 px-4 bg-gray-100 min-h-screen pb-32">
        <CreditNoteDocument ref={docRef} cn={cn} company={company} />
      </div>
    </>
  );
}
