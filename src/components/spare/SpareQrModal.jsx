"use client";

import { useEffect, useState } from "react";
import { X, Download, ExternalLink, Copy, Check, MapPin, Package } from "lucide-react";
import {
  buildSpareQrUrl,
  createQrDataUrl,
  downloadSingleSpareLabelPng,
  getDefaultQrBaseUrl,
  saveQrBaseUrl,
} from "@/lib/spareQrClient";

export default function SpareQrModal({ spare, onClose }) {
  const [baseUrl, setBaseUrl] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [liveDetails, setLiveDetails] = useState(null);

  const spareId = spare?.spare_id ?? spare?.id;

  useEffect(() => {
    setBaseUrl(getDefaultQrBaseUrl());
  }, []);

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

  const scanUrl = spareId && baseUrl ? buildSpareQrUrl(spareId, baseUrl) : "";

  useEffect(() => {
    if (!scanUrl) return;
    let active = true;
    createQrDataUrl(scanUrl, 280)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [scanUrl]);

  if (!spare) return null;

  const handleCopy = async () => {
    if (!scanUrl) return;
    try {
      await navigator.clipboard.writeText(scanUrl);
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
      await downloadSingleSpareLabelPng(effectiveSpare, baseUrl);
    } catch (err) {
      console.error("Failed to download QR label:", err);
      alert("Failed to download QR PNG.");
    } finally {
      setDownloading(false);
    }
  };

  const handleBaseUrlChange = (e) => {
    const val = e.target.value;
    setBaseUrl(val);
    if (/^https?:\/\//i.test(val.trim())) {
      saveQrBaseUrl(val);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate">Spare QR Code</h3>
            <p className="text-[11px] text-slate-300 truncate">
              ID: {effectiveSpare.spare_id}
              {effectiveSpare.spare_number ? ` • ${effectiveSpare.spare_number}` : ""}
            </p>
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
          {/* QR Preview */}
          <div className="flex flex-col items-center justify-center border border-slate-200 rounded-xl p-3 bg-slate-50">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for spare ${effectiveSpare.spare_id}`}
                className="w-52 h-52 bg-white rounded-lg p-2 border border-slate-200"
              />
            ) : (
              <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-400">
                Generating QR…
              </div>
            )}
            <p className="mt-2 text-sm font-bold text-slate-900 text-center line-clamp-2">
              {effectiveSpare.item_name || "-"}
            </p>
            <div className="mt-1.5 flex items-center gap-3 text-xs">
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

          {/* Editable Base URL */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Scan Base URL (change for mobile/LAN or live domain)
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={handleBaseUrlChange}
              placeholder="https://app.dynacleanindustries.com"
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-slate-400"
            />
          </div>

          {/* Scan URL display */}
          <div className="flex items-center gap-1.5 bg-slate-100 rounded-md px-2.5 py-1.5">
            <span className="text-[11px] text-slate-600 truncate flex-1">
              {scanUrl}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="text-slate-600 hover:text-slate-900 shrink-0"
              title="Copy link"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || !qrDataUrl}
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
              Open Scan Page
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
