"use client";

import { useState } from "react";
import {
  MapPin,
  Package,
  Hash,
  RefreshCw,
  ImageOff,
  X,
  Maximize2,
  Clock,
} from "lucide-react";

function formatUpdatedAt(value) {
  if (!value) return "Not updated yet";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SpareQrView({ initialSpare }) {
  const [spare, setSpare] = useState(initialSpare);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [imgError, setImgError] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshError("");
    try {
      const res = await fetch(`/api/spare/qr/${spare.spare_id}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Could not refresh spare details");
      }
      const data = await res.json();
      setSpare(data);
      setImgError(false);
    } catch {
      setRefreshError("Failed to refresh live stock. Please try again.");
    } finally {
      setRefreshing(false);
    }
  };

  const inStock = Number(spare.available_qty) > 0;
  const hasImage = Boolean(spare.image) && !imgError;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 via-slate-50 to-white px-4 py-6 sm:py-10">
      <div className="max-w-md mx-auto">
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
          {/* Header */}
          <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-slate-300 font-medium">
                Spare Part Details
              </p>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <span className="inline-flex items-center gap-1 text-sm font-bold text-white">
                  <Hash className="w-3.5 h-3.5 text-sky-400" />
                  Spare ID: {spare.spare_id}
                </span>
                {spare.spare_number && (
                  <span className="text-[11px] bg-white/15 text-slate-100 px-2 py-0.5 rounded-full">
                    {spare.spare_number}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh live stock"
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>

          {/* Image */}
          <div className="relative bg-slate-100 border-b border-slate-200">
            {hasImage ? (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="block w-full relative group focus:outline-none"
                aria-label="Zoom spare image"
              >
                <img
                  src={spare.image}
                  alt={spare.item_name || `Spare ${spare.spare_id}`}
                  onError={() => setImgError(true)}
                  className="w-full h-64 sm:h-72 object-contain bg-white p-3"
                />
                <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/70 text-white text-[11px] px-2.5 py-1 backdrop-blur-sm">
                  <Maximize2 className="w-3 h-3" />
                  Tap to zoom
                </span>
              </button>
            ) : (
              <div className="w-full h-56 flex flex-col items-center justify-center text-slate-400 gap-2">
                <ImageOff className="w-10 h-10" />
                <span className="text-xs font-medium">No image available</span>
              </div>
            )}
          </div>

          {/* Details */}
          <div className="p-5 space-y-4">
            {refreshError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {refreshError}
              </div>
            )}

            {/* Name */}
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                Name
              </p>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5 leading-snug break-words">
                {spare.item_name || "-"}
              </h1>
            </div>

            {/* Key info grid */}
            <div className="grid grid-cols-1 gap-3">
              {/* Spare ID Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-slate-200/80 flex items-center justify-center shrink-0">
                    <Hash className="w-4 h-4 text-slate-700" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-slate-500 font-medium">
                      Spare ID
                    </p>
                    <p className="text-base font-bold text-slate-900 break-all">
                      {spare.spare_id}
                    </p>
                  </div>
                </div>
                {spare.spare_number && (
                  <div className="text-right shrink-0">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500 font-medium">
                      Spare No
                    </p>
                    <p className="text-sm font-semibold text-slate-700">
                      {spare.spare_number}
                    </p>
                  </div>
                )}
              </div>

              {/* Available Qty Card */}
              <div
                className={`rounded-xl border px-4 py-3.5 ${
                  inStock
                    ? "border-emerald-200 bg-emerald-50/70"
                    : "border-red-200 bg-red-50/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        inStock ? "bg-emerald-100" : "bg-red-100"
                      }`}
                    >
                      <Package
                        className={`w-4.5 h-4.5 ${
                          inStock ? "text-emerald-700" : "text-red-700"
                        }`}
                      />
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-slate-600 font-medium">
                        Available Qty
                      </p>
                      <p
                        className={`text-2xl font-extrabold leading-tight ${
                          inStock ? "text-emerald-800" : "text-red-700"
                        }`}
                      >
                        {Number(spare.available_qty ?? 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      inStock
                        ? "bg-emerald-600 text-white"
                        : "bg-red-600 text-white"
                    }`}
                  >
                    {inStock ? "In Stock" : "Out of Stock"}
                  </span>
                </div>

                {/* Godown breakdown */}
                <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-black/10">
                  <div className="bg-white/80 rounded-lg px-3 py-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-600">Delhi</span>
                    <span className="font-bold text-slate-900">
                      {Number(spare.delhi_qty ?? 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="bg-white/80 rounded-lg px-3 py-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-600">South</span>
                    <span className="font-bold text-slate-900">
                      {Number(spare.south_qty ?? 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              </div>

              {/* Storage Location Card */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3.5 flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-4.5 h-4.5 text-blue-700" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-wide text-slate-600 font-medium">
                    Storage Location
                  </p>
                  <p
                    className={`text-base font-bold mt-0.5 break-words ${
                      spare.location ? "text-blue-900" : "text-slate-400 italic"
                    }`}
                  >
                    {spare.location || "Not set"}
                  </p>
                </div>
              </div>
            </div>

            {/* Updated footer */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <Clock className="w-3.5 h-3.5" />
              <span>Last updated: {formatUpdatedAt(spare.updated_at)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Image Lightbox */}
      {zoomOpen && hasImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            aria-label="Close zoom"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={spare.image}
            alt={spare.item_name || `Spare ${spare.spare_id}`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] object-contain rounded-lg bg-white p-2"
          />
        </div>
      )}
    </div>
  );
}
