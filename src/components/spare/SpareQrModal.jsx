"use client";

import { useEffect, useState } from "react";
import { X, Download, ExternalLink, Copy, Check, MapPin, Package, Barcode } from "lucide-react";
import {
  createBarcodeDataUrl,
  downloadSingleSpareLabelPng,
  getSpareBarcodeValue,
} from "@/lib/spareQrClient";

export default function SpareQrModal({ spare, onClose }) {
  const [barcodeDataUrl, setBarcodeDataUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [liveDetails, setLiveDetails] = useState(null);

  const spareId = spare?.spare_id ?? spare?.id;

  // Fetch freshest live details for this spare (qty + storage location)
  useEffect(() => {
    if (!spareId) return;
    let active = true;
    fetch(`/api/spare/qr/${spareId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setLiveDetails(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [spareId]);

  const effectiveSpare = liveDetails || {
    spare_id: spareId,
    spare_number: spare?.spare_number || "",
    item_name: spare?.item_name || spare?.spare_name || "",
    image: spare?.image || spare?.spare_image || "",
    available_qty: Number(spare?.available_qty ?? spare?.total_qty ?? spare?.total ?? 0),
    location: spare?.location || "",
  };

  const barcodeValue = getSpareBarcodeValue(effectiveSpare);

  useEffect(() => {
    if (!barcodeValue) {
      setBarcodeDataUrl("");
      return;
    }
    try {
      const dataUrl = createBarcodeDataUrl(barcodeValue, {
        width: 2.8,
        height: 90,
        fontSize: 18,
        margin: 10,
      });
      setBarcodeDataUrl(dataUrl);
    } catch (err) {
      console.error("Failed to generate barcode:", err);
      setBarcodeDataUrl("");
    }
  }, [barcodeValue]);

  if (!spare) return null;

  const handleCopy = async () => {
    if (!barcodeValue) return;
    try {
      await navigator.clipboard.writeText(barcodeValue);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadSingleSpareLabelPng(effectiveSpare);
    } catch (err) {
      console.error("Failed to download barcode label:", err);
      alert("Failed to download barcode PNG.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Barcode className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">Spare Barcode</h3>
              <p className="text-[11px] text-slate-300 truncate">
                ID: {effectiveSpare.spare_id}
                {effectiveSpare.spare_number ? ` • Spare No: ${effectiveSpare.spare_number}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Barcode Preview */}
          <div className="flex flex-col items-center justify-center border border-slate-200 rounded-xl p-4 bg-slate-50">
            {barcodeDataUrl ? (
              <div className="w-full bg-white rounded-lg p-3 border border-slate-200 flex items-center justify-center">
                <img
                  src={barcodeDataUrl}
                  alt={`Barcode for spare ${effectiveSpare.spare_id}`}
                  className="max-w-full h-28 object-contain"
                />
              </div>
            ) : (
              <div className="w-full h-28 flex items-center justify-center text-xs text-slate-400">
                Generating barcode…
              </div>
            )}
            <p className="mt-3 text-sm font-bold text-slate-900 text-center line-clamp-2">
              {effectiveSpare.item_name || "-"}
            </p>
            <div className="mt-1.5 flex items-center gap-3 text-xs flex-wrap justify-center">
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <Package className="w-3.5 h-3.5" />
                Qty: {Number(effectiveSpare.available_qty ?? 0)}
              </span>
              <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                <MapPin className="w-3.5 h-3.5" />
                {effectiveSpare.location || "No location"}
              </span>
            </div>
          </div>

          {/* Barcode Value Copy */}
          <div className="flex items-center justify-between gap-2 bg-slate-100 rounded-md px-3 py-2">
            <div className="text-xs text-slate-600 truncate">
              Code: <span className="font-bold text-slate-900">{barcodeValue}</span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="text-slate-600 hover:text-slate-900 shrink-0 inline-flex items-center gap-1 text-[11px] font-medium"
              title="Copy barcode value"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-600">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || !barcodeDataUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? "Saving…" : "Download PNG"}
            </button>
            <a
              href={`/spare-qr/${effectiveSpare.spare_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Details
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
