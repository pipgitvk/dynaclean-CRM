"use client";

import { useState } from "react";
import { MapPin, RefreshCw, ImageOff, X, PackageMinus, CheckCircle2 } from "lucide-react";
import SpareIssueModal from "@/components/spare/SpareIssueModal";

function formatUpdatedAt(value) {
  if (!value) return "Not updated yet";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);

  const day = String(d.getDate()).padStart(2, "0");
  const month = d.toLocaleString("en-IN", { month: "short" });
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "pm" : "am";
  hours = hours % 12 || 12;
  const hh = String(hours).padStart(2, "0");

  return `${day}-${month}-${year}, ${hh}:${minutes} ${ampm}`;
}

export default function SpareQrView({ initialSpare }) {
  const [spare, setSpare] = useState(initialSpare);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [imgError, setImgError] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueSuccess, setIssueSuccess] = useState("");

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
    <div className="min-h-screen bg-[#F3F4FC] sm:py-6">
      <div className="max-w-md mx-auto bg-[#F3F4FC] min-h-screen sm:min-h-0 sm:rounded-3xl sm:overflow-hidden sm:shadow-xl sm:border sm:border-slate-200/80">
        {/* Top Purple Header */}
        <div className="bg-[#3D1298] text-white px-5 pt-6 pb-20">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[22px] font-extrabold tracking-tight leading-tight">
                Spare Part Details
              </h1>
              <p className="text-[13px] text-white/85 mt-1 truncate">
                Spare ID: {spare.spare_id}
                {spare.spare_number ? `, Spare No: ${spare.spare_number}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh live stock"
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F7D969] hover:bg-[#f2cf4e] text-[#111827] text-sm font-bold shadow-sm transition active:scale-95 disabled:opacity-70"
            >
              {refreshing && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Refresh
            </button>
          </div>
        </div>

        {/* Main Content overlapping header */}
        <div className="px-4 -mt-14 pb-8 space-y-4">
          {refreshError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 shadow-sm">
              {refreshError}
            </div>
          )}

          {issueSuccess && (
            <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 shadow-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{issueSuccess}</span>
            </div>
          )}

          {/* White Image + Name Card */}
          <div className="bg-white rounded-3xl shadow-md shadow-slate-900/5 overflow-hidden p-4">
            <div className="relative flex items-center justify-center bg-white rounded-2xl overflow-hidden">
              {hasImage ? (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  className="block w-full relative focus:outline-none"
                  aria-label="Zoom spare image"
                >
                  <img
                    src={spare.image}
                    alt={spare.item_name || `Spare ${spare.spare_id}`}
                    onError={() => setImgError(true)}
                    className="w-full h-60 object-contain mx-auto bg-white"
                  />
                  <span className="absolute bottom-2 right-1 inline-flex items-center rounded-full bg-[#131A38] text-white text-xs font-semibold px-4 py-2 shadow-md">
                    Tap to zoom
                  </span>
                </button>
              ) : (
                <div className="w-full h-52 flex flex-col items-center justify-center text-slate-400 gap-2 bg-slate-50 rounded-2xl">
                  <ImageOff className="w-10 h-10" />
                  <span className="text-xs font-medium">No image available</span>
                </div>
              )}
            </div>

            <h2 className="mt-3 text-[20px] font-bold text-[#0F172A] leading-snug break-words">
              {spare.item_name || "-"}
            </h2>
          </div>

          {/* Spare ID & Spare No Side-by-Side Cards */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="bg-[#662FD9] text-white rounded-2xl px-4 py-3.5 shadow-sm">
              <p className="text-[13px] font-medium text-white/90">Spare ID</p>
              <p className="text-[28px] font-extrabold leading-tight mt-0.5 break-all">
                {spare.spare_id}
              </p>
            </div>
            <div className="bg-[#1F6B60] text-white rounded-2xl px-4 py-3.5 shadow-sm">
              <p className="text-[13px] font-medium text-white/90">Spare No</p>
              <p className="text-[28px] font-extrabold leading-tight mt-0.5 break-all">
                {spare.spare_number || "-"}
              </p>
            </div>
          </div>

          {/* Available Qty Card */}
          <div
            className={`rounded-2xl px-4 py-4 ${
              inStock ? "bg-[#E6F6EE]" : "bg-[#FEEAE6]"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-medium text-slate-700">
                  Available Qty
                </p>
                <p
                  className={`text-[36px] font-extrabold leading-none mt-1.5 ${
                    inStock ? "text-[#0F6E4A]" : "text-[#A32620]"
                  }`}
                >
                  {Number(spare.available_qty ?? 0).toLocaleString("en-IN")}
                </p>
              </div>
              <span
                className={`shrink-0 px-5 py-2 rounded-full text-sm font-bold text-white shadow-sm ${
                  inStock ? "bg-[#0F7652]" : "bg-[#A32620]"
                }`}
              >
                {inStock ? "In Stock" : "Out of Stock"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="bg-white rounded-xl px-4 py-2.5 flex items-center justify-between shadow-sm/50">
                <span className="text-[14px] font-medium text-slate-700">
                  Delhi
                </span>
                <span className="text-[16px] font-extrabold text-[#0F172A]">
                  {Number(spare.delhi_qty ?? 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="bg-white rounded-xl px-4 py-2.5 flex items-center justify-between shadow-sm/50">
                <span className="text-[14px] font-medium text-slate-700">
                  South
                </span>
                <span className="text-[16px] font-extrabold text-[#0F172A]">
                  {Number(spare.south_qty ?? 0).toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>

          {/* Storage Location Card */}
          <div className="rounded-2xl bg-[#DEF0FA] px-4 py-4 flex items-center gap-3.5">
            <MapPin className="w-7 h-7 text-[#163B59] shrink-0" strokeWidth={2} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-slate-600">
                Storage Location
              </p>
              <p
                className={`text-[18px] font-bold mt-0.5 break-words ${
                  spare.location ? "text-[#0F172A]" : "text-slate-400 italic"
                }`}
              >
                {spare.location || "Not set"}
              </p>
            </div>
          </div>

          {/* Issue Stock Button */}
          <button
            type="button"
            onClick={() => {
              setIssueSuccess("");
              setIssueOpen(true);
            }}
            disabled={!inStock}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#3D1298] hover:bg-[#310e7d] text-white font-bold text-base py-3.5 shadow-md transition active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <PackageMinus className="w-5 h-5 text-[#F7D969]" />
            {inStock ? "Issue" : "Issue (Out of Stock)"}
          </button>

          {/* Last Updated Timestamp */}
          <p className="text-center text-[13px] text-slate-600 pt-1">
            Last updated: {formatUpdatedAt(spare.updated_at)}
          </p>
        </div>
      </div>

      <SpareIssueModal
        open={issueOpen}
        spare={spare}
        onClose={() => setIssueOpen(false)}
        onIssued={(updatedSpare, meta) => {
          if (updatedSpare) {
            setSpare(updatedSpare);
            setImgError(false);
          }
          setIssueSuccess(
            `Issued ${meta.issue_qty} qty for ${meta.product_code} (${meta.product_name || "Machine"}). Stock updated!`
          );
        }}
      />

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
