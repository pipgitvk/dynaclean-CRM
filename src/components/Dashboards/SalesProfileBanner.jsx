"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { User, Camera, Loader2, BarChart3, FileText, Calendar, ArrowRight } from "lucide-react";
import dayjs from "dayjs";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

function formatAmount(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function mixWithWhite(hex, accentRatio = 0.35) {
  const m = String(hex || "").match(/^#([0-9a-f]{6})$/i);
  if (!m) return "#93c5fd";
  const num = parseInt(m[1], 16);
  const r = Math.round(((num >> 16) & 255) * accentRatio + 255 * (1 - accentRatio));
  const g = Math.round(((num >> 8) & 255) * accentRatio + 255 * (1 - accentRatio));
  const b = Math.round((num & 255) * accentRatio + 255 * (1 - accentRatio));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export default function SalesProfileBanner({
  name,
  empId,
  role,
  reportingManager,
  photoUrl,
}) {
  const fileInputRef = useRef(null);
  const [currentPhotoUrl, setCurrentPhotoUrl] = useState(photoUrl || "");
  const [imgError, setImgError] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoMsg, setPhotoMsg] = useState({ type: "", text: "" });
  const [loadingTarget, setLoadingTarget] = useState(true);
  const [target, setTarget] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [accentHex, setAccentHex] = useState("#2563eb");
  const [reportCounts, setReportCounts] = useState({
    today: null,
    lead: null,
    tl: null,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("sales-theme-accent");
    if (saved && /^#[0-9a-f]{6}$/i.test(saved)) {
      setAccentHex(saved);
    }
    const onThemeChange = (e) => {
      if (e?.detail && /^#[0-9a-f]{6}$/i.test(e.detail)) {
        setAccentHex(e.detail);
      }
    };
    window.addEventListener("sales-theme-change", onThemeChange);
    return () => window.removeEventListener("sales-theme-change", onThemeChange);
  }, []);

  useEffect(() => {
    setCurrentPhotoUrl(photoUrl || "");
    setImgError(false);
  }, [photoUrl]);

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingPhoto(true);
    setPhotoMsg({ type: "", text: "" });

    try {
      const formData = new FormData();
      formData.append("photo", file);

      const res = await fetch("/api/sales-dashboard/profile-photo", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setPhotoMsg({
          type: "error",
          text: data?.error || "Failed to update photo.",
        });
        return;
      }

      const sep = data.photoUrl.includes("?") ? "&" : "?";
      setCurrentPhotoUrl(`${data.photoUrl}${sep}v=${Date.now()}`);
      setImgError(false);
      setPhotoMsg({ type: "success", text: "Profile photo updated!" });
      setTimeout(() => setPhotoMsg({ type: "", text: "" }), 2500);
    } catch {
      setPhotoMsg({
        type: "error",
        text: "Network error while uploading photo.",
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/employee-target", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setTarget(Number(data?.target || 0));
        setCompleted(Number(data?.completed_orders || 0));
      })
      .catch(() => {
        if (!active) return;
        setTarget(0);
        setCompleted(0);
      })
      .finally(() => {
        if (active) setLoadingTarget(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const today = dayjs().format("YYYY-MM-DD");
    const startDate = `${today} 00:00:00`;
    const endDate = `${today} 23:59:59`;

    Promise.all([
      fetch(
        `/api/dashboard-data?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
        { cache: "no-store" }
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((d) =>
          d
            ? (d.followups?.length || 0) +
              (d.quotations?.length || 0) +
              (d.newOrders?.length || 0) +
              (d.demos?.length || 0)
            : 0
        )
        .catch(() => 0),
      fetch("/api/sales-dashboard/quick-cards", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => Number(d?.lead_report?.total || 0))
        .catch(() => 0),
      fetch("/api/dashboard/todays-reporting", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => Number(d?.count || 0))
        .catch(() => 0),
    ]).then(([todayCount, leadCount, tlCount]) => {
      if (!active) return;
      setReportCounts({ today: todayCount, lead: leadCount, tl: tlCount });
    });

    return () => {
      active = false;
    };
  }, []);

  const showPhoto = Boolean(currentPhotoUrl) && !imgError;
  const hasTarget = target > 0;
  const percent = hasTarget ? Math.round((completed / target) * 100) : 0;

  const donutData =
    completed > 0 || target > 0
      ? [
          { name: "Achieved", value: Math.max(completed, 0) },
          { name: "Target", value: Math.max(target, 0) },
        ]
      : [{ name: "No Data", value: 1 }];

  const accentSoftHex = mixWithWhite(accentHex, 0.38);
  const donutColors =
    completed > 0 || target > 0 ? [accentHex, accentSoftHex] : ["#e2e8f0"];

  return (
    <div className="flex w-full flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-stretch sm:justify-between">
      {/* Left: Profile Card with active theme shading */}
      <div className="sales-theme-card relative overflow-hidden w-full sm:w-auto sm:min-w-[300px] sm:min-h-[200px] shrink-0 flex flex-row items-center gap-4 text-left rounded-2xl border p-4 shadow-sm">
        <span
          aria-hidden
          className="sales-theme-orb pointer-events-none absolute -bottom-10 -right-10 h-36 w-36 rounded-full blur-2xl"
        />
        <span
          aria-hidden
          className="sales-theme-orb-soft pointer-events-none absolute -top-10 -left-8 h-28 w-28 rounded-full blur-2xl"
        />

        {/* Profile Photo / Icon + Change button */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingPhoto}
            title="Change profile photo"
            className="sales-theme-accent-soft group relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full ring-3 ring-white shadow-md focus:outline-none focus:ring-2 disabled:opacity-70"
          >
            {showPhoto ? (
              <img
                src={currentPhotoUrl}
                alt={name || "Profile"}
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-8 w-8" />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
              {uploadingPhoto ? (
                <Loader2 className="h-6 w-6 animate-spin text-white" />
              ) : (
                <Camera className="h-6 w-6 text-white" />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingPhoto}
            title="Change photo"
            aria-label="Change profile photo"
            className="sales-theme-accent-bg absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-white shadow hover:opacity-90 disabled:opacity-60"
          >
            {uploadingPhoto ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Camera className="h-3 w-3" />
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={handlePhotoChange}
          />
        </div>

        {/* Details on right side of photo */}
        <div className="relative min-w-0 flex-1 space-y-0.5 text-sm">
          <p className="text-xs font-semibold text-slate-600 break-words leading-tight">
            Manager:{" "}
            <span className="font-bold text-slate-900">
              {reportingManager || "-"}
            </span>
          </p>
          <p className="text-lg font-extrabold text-slate-900 leading-tight break-words">
            {name || "-"}
          </p>
          <p className="sales-theme-accent-text text-xs font-bold">
            ID: {empId ?? "-"}
          </p>
          {role && (
            <p className="text-xs font-semibold text-slate-700">
              Role: <span className="sales-theme-accent-text font-extrabold">{role}</span>
            </p>
          )}
          {photoMsg.text && (
            <p
              className={`text-[11px] font-medium pt-0.5 ${
                photoMsg.type === "error" ? "text-red-600" : "text-emerald-600"
              }`}
            >
              {photoMsg.text}
            </p>
          )}
        </div>
      </div>

      {/* Middle: Quick Report Buttons in the gap */}
      <div className="flex flex-1 flex-wrap items-center justify-center gap-2.5 self-center lg:px-4">
        <Link
          href="/sales-dashboard/today-reports"
          className="sales-theme-card group inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-bold text-slate-900 shadow-sm transition hover:shadow-md whitespace-nowrap"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-500 text-white shadow-xs">
            <FileText size={16} />
          </span>
          <span>Today Report</span>
          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold tabular-nums text-violet-700">
            {reportCounts.today === null ? "…" : reportCounts.today}
          </span>
          <ArrowRight
            size={15}
            className="text-violet-500 transition group-hover:translate-x-0.5"
          />
        </Link>

        <Link
          href="/sales-dashboard/lead-reports"
          className="sales-theme-card group inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-bold text-slate-900 shadow-sm transition hover:shadow-md whitespace-nowrap"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <BarChart3 size={16} />
          </span>
          <span>Lead Report</span>
          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold tabular-nums text-indigo-700">
            {reportCounts.lead === null ? "…" : reportCounts.lead}
          </span>
          <ArrowRight
            size={15}
            className="text-indigo-600 transition group-hover:translate-x-0.5"
          />
        </Link>

        <Link
          href="/sales-dashboard/tl-report"
          className="sales-theme-card group inline-flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-bold text-slate-900 shadow-sm transition hover:shadow-md whitespace-nowrap"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-orange-500 text-white shadow-xs">
            <Calendar size={16} />
          </span>
          <span>TL Report</span>
          <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold tabular-nums text-orange-700">
            {reportCounts.tl === null ? "…" : reportCounts.tl}
          </span>
          <ArrowRight
            size={15}
            className="text-orange-500 transition group-hover:translate-x-0.5"
          />
        </Link>
      </div>

      {/* Right: Compact Target vs Achieved Donut Card */}
      <div className="sales-theme-card relative overflow-hidden w-full sm:w-auto sm:min-w-[460px] sm:min-h-[200px] shrink-0 flex flex-col justify-between rounded-2xl border p-4 shadow-sm">
        <span
          aria-hidden
          className="sales-theme-orb pointer-events-none absolute -bottom-10 -right-10 h-36 w-36 rounded-full blur-2xl"
        />
        <span
          aria-hidden
          className="sales-theme-orb-soft pointer-events-none absolute -top-10 -left-8 h-28 w-28 rounded-full blur-2xl"
        />
        <div className="relative mb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="sales-theme-accent-soft grid h-8 w-8 shrink-0 place-items-center rounded-lg">
              <BarChart3 size={15} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 leading-tight">
                Target vs Achieved
              </h2>
              <p className="text-[11px] font-semibold text-slate-600">
                {dayjs().format("MMMM YYYY")}
              </p>
            </div>
          </div>

          {!loadingTarget && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold tabular-nums text-slate-800">
                Target: {hasTarget ? `₹${formatAmount(target)}` : "—"}
              </span>
              <span className="sales-theme-accent-soft rounded-full px-2.5 py-0.5 font-semibold tabular-nums">
                Achieved: ₹{formatAmount(completed)}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-bold tabular-nums text-slate-900">
                {hasTarget ? `${percent}%` : "—"}
              </span>
            </div>
          )}
        </div>

        {loadingTarget ? (
          <div className="flex h-[112px] items-center justify-center text-slate-400">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
          </div>
        ) : (
          <div className="relative flex flex-1 flex-col items-center justify-center gap-4 sm:flex-row">
            {/* Donut Ring */}
            <div className="relative h-[112px] w-[112px] shrink-0">
              <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-extrabold leading-none tabular-nums text-slate-900">
                  {hasTarget ? `${percent}%` : "—"}
                </span>
                <span className="mt-0.5 text-[10px] font-semibold text-slate-600">
                  Achieved
                </span>
              </div>
              <div className="relative z-10 h-full w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={37}
                      outerRadius={52}
                      startAngle={90}
                      endAngle={-270}
                      stroke="none"
                    >
                      {donutData.map((_, idx) => (
                        <Cell
                          key={`cell-${idx}`}
                          fill={donutColors[idx % donutColors.length]}
                        />
                      ))}
                    </Pie>
                    {(completed > 0 || target > 0) && (
                      <Tooltip
                        formatter={(val, labelName) => [
                          `₹${formatAmount(val)}`,
                          labelName,
                        ]}
                        wrapperStyle={{ zIndex: 50, pointerEvents: "none" }}
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: 10,
                          fontSize: 12,
                          fontWeight: 600,
                          boxShadow: "0 10px 25px -5px rgba(15,23,42,0.16)",
                        }}
                      />
                    )}
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right Legend Breakdown */}
            <div className="flex flex-1 flex-col gap-3 sm:border-l sm:border-sky-100 sm:pl-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{ backgroundColor: accentSoftHex }}
                  />
                  <span className="text-xs font-bold text-slate-700">
                    Target
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold tabular-nums text-slate-900">
                    {hasTarget ? `₹${formatAmount(target)}` : "—"}
                  </span>
                  <span className="sales-theme-accent-soft rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums">
                    (100%)
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{ backgroundColor: accentHex }}
                  />
                  <span className="text-xs font-bold text-slate-700">
                    Achieved
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold tabular-nums text-slate-900">
                    ₹{formatAmount(completed)}
                  </span>
                  <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 text-[11px] font-bold tabular-nums text-emerald-700">
                    ({hasTarget ? `${percent}%` : "—"})
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
