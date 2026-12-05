"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CircleAlert,
  ClipboardList,
  ExternalLink,
  FileUp,
  Hash,
  Loader2,
  MessageSquareText,
  PackageCheck,
  Save,
  Video,
  X,
} from "lucide-react";

const STEP_DEFS = [
  { key: "video_360", title: "360° video of machine with serial number" },
  { key: "video_problem", title: "Problem showing video" },
  { key: "video_damaged", title: "Damaged parts video" },
  { key: "video_completion", title: "Completion video" },
];

// Common spare parts checklist
const SPARE_PARTS_OPTIONS = [
  "Motor",
  "Squeegee Blade",
  "Brush",
  "Belt",
  "Filter",
  "Battery",
  "Switch",
  "Cable",
  "Wheel",
  "Carbon Brush",
  "Coupling / Drive Disk",
  "Handle",
  "Fuse",
  "Rubber Brush",
  "Oil / Grease",
  "Other",
];

const inputClass =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-medium text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100";
const labelClass = "block text-sm font-semibold text-slate-700";
const selectClass =
  "rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-sm outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100";

function todayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function uploadToCloudinary(file, serviceId, subFolder) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("folder", `service_quick_reports/${serviceId}${subFolder ? "/" + subFolder : ""}`);
  const res = await fetch("/api/cloudinary/upload", { method: "POST", body: fd });
  const data = await res.json();
  if (!res.ok || !data.secure_url) {
    throw new Error(data.error || "Upload failed");
  }
  return data.secure_url;
}

export default function QuickServiceReportPage() {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const serviceId = String(params?.service_id || "");
  const dashboardBase = pathname?.split("/").filter(Boolean)[0] || "admin-dashboard";
  const listHref = `/${dashboardBase}/service-before-installation/open-completions?openCompletionsBucket=total_registered`;
  const completedHref = `/${dashboardBase}/service-before-installation/open-completions?openCompletionsBucket=completed`;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [service, setService] = useState(null);
  const [remark, setRemark] = useState("");
  const [completedBy, setCompletedBy] = useState("");
  const [engineers, setEngineers] = useState([]);
  const [engineersLoading, setEngineersLoading] = useState(true);
  const [engineersLoadFailed, setEngineersLoadFailed] = useState(false);

  const [submitDate] = useState(todayYmd());
  const [completionDate, setCompletionDate] = useState(todayYmd());

  // stepVideos: { video_360: { done: 'yes'|'no', url: '' }, ... }
  const [stepVideos, setStepVideos] = useState(() => {
    const obj = {};
    STEP_DEFS.forEach((s) => (obj[s.key] = { done: "", url: "" }));
    return obj;
  });
  const [stepVideosEnabled, setStepVideosEnabled] = useState("");
  const [uploadingStep, setUploadingStep] = useState("");

  const [spareReplaced, setSpareReplaced] = useState("");
  const [spareParts, setSpareParts] = useState([]);
  const [otherSpare, setOtherSpare] = useState("");

  const [reportFile, setReportFile] = useState(null);
  const [reportFileUrl, setReportFileUrl] = useState("");
  const [reportUploading, setReportUploading] = useState(false);
  const [reportPreview, setReportPreview] = useState("");

  const load = useCallback(async () => {
    if (!serviceId) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/quick-service-report/${serviceId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to load");
      setService(data.service);
      if (data.quickReport) {
        if (data.quickReport.completion_date) setCompletionDate(data.quickReport.completion_date);
        if (data.quickReport.step_videos_json) {
          try {
            const parsed = JSON.parse(data.quickReport.step_videos_json);
            setStepVideosEnabled(
              parsed.enabled === "yes" || parsed.enabled === "no"
                ? parsed.enabled
                : STEP_DEFS.some((step) => parsed[step.key]?.done || parsed[step.key]?.url)
                  ? "yes"
                  : "",
            );
            setStepVideos((prev) => {
              const next = { ...prev };
              STEP_DEFS.forEach((s) => {
                if (parsed[s.key]) {
                  next[s.key] = {
                    done: parsed[s.key].done || "",
                    url: parsed[s.key].url || "",
                  };
                }
              });
              return next;
            });
          } catch {
            /* ignore */
          }
        }
        if (data.quickReport.spare_replaced) setSpareReplaced(data.quickReport.spare_replaced);
        if (data.quickReport.remark) setRemark(data.quickReport.remark);
        if (data.quickReport.completed_by || data.quickReport.service_engineer) {
          setCompletedBy(data.quickReport.completed_by || data.quickReport.service_engineer);
        }
        if (data.quickReport.spare_parts_json) {
          try {
            setSpareParts(JSON.parse(data.quickReport.spare_parts_json) || []);
          } catch {
            /* ignore */
          }
        }
        if (data.quickReport.report_file_url) setReportFileUrl(data.quickReport.report_file_url);
      }
    } catch (err) {
      setError(err.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [serviceId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    fetch("/api/service-engineers/active", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load service engineers");
        return res.json();
      })
      .then((data) => {
        setEngineers(data.users?.map((user) => user.username).filter(Boolean) || []);
      })
      .catch(() => setEngineersLoadFailed(true))
      .finally(() => setEngineersLoading(false));
  }, []);

  const updateStepDone = (key, done) => {
    setStepVideos((prev) => ({
      ...prev,
      [key]: { ...prev[key], done, url: done === "no" ? "" : prev[key].url },
    }));
  };

  const handleStepVideoUpload = async (key, file) => {
    if (!file) return;
    setError("");
    setUploadingStep(key);
    try {
      const url = await uploadToCloudinary(file, serviceId, "videos");
      setStepVideos((prev) => ({
        ...prev,
        [key]: { done: "yes", url },
      }));
    } catch (err) {
      setError(err.message || "Video upload failed");
    } finally {
      setUploadingStep("");
    }
  };

  const toggleSparePart = (part) => {
    setSpareParts((prev) =>
      prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part],
    );
  };

  const handleReportFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok =
      file.type === "application/pdf" ||
      String(file.type || "").startsWith("image/") ||
      /\.(pdf|jpe?g|png|webp|gif|bmp)$/i.test(file.name);
    if (!ok) {
      setError("Choose a PDF or image file.");
      e.target.value = "";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("File is too large. Maximum size is 25 MB.");
      e.target.value = "";
      return;
    }
    setError("");
    setReportFile(file);
    setReportPreview(URL.createObjectURL(file));
  };

  const uploadReportFile = async () => {
    if (!reportFile) return "";
    setReportUploading(true);
    try {
      const url = await uploadToCloudinary(reportFile, serviceId, "");
      setReportFileUrl(url);
      return url;
    } catch (err) {
      setError(err.message || "Report upload failed");
      return "";
    } finally {
      setReportUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaved(false);

    if (!completionDate) {
      setError("Completion date is required.");
      return;
    }

    // Build step videos payload
    const stepVideosPayload = { enabled: stepVideosEnabled };
    if (stepVideosEnabled === "yes") {
      for (const s of STEP_DEFS) {
        const v = stepVideos[s.key];
        if (v.done === "yes" && !v.url) {
          setError(`Upload video for "${s.title}" or mark as No.`);
          return;
        }
        if (v.done) {
          stepVideosPayload[s.key] = { done: v.done, url: v.url || "" };
        }
      }
    }

    // Upload report file if selected
    let finalReportUrl = reportFileUrl;
    if (reportFile) {
      finalReportUrl = await uploadReportFile();
      if (!finalReportUrl) return;
    }

    // Build spare parts list
    let finalSpareParts = spareReplaced === "yes" ? [...spareParts] : [];
    if (spareReplaced === "yes" && otherSpare.trim()) {
      finalSpareParts = [...finalSpareParts, otherSpare.trim()];
    }
    finalSpareParts = [...new Set(finalSpareParts)];

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("submit_date", submitDate);
      fd.append("completion_date", completionDate);
      fd.append("step_videos_json", JSON.stringify(stepVideosPayload));
      fd.append("spare_replaced", spareReplaced);
      fd.append("spare_parts_json", JSON.stringify(finalSpareParts));
      fd.append("remark", remark);
      fd.append("completed_by", completedBy);
      if (finalReportUrl) fd.append("existing_report_file_url", finalReportUrl);

      const res = await fetch(`/api/quick-service-report/${serviceId}`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not save report.");
      setSaved(true);
      setReportFile(null);
      setReportPreview("");
      router.replace(completedHref);
    } catch (err) {
      setError(err.message || "Could not save report.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-violet-50/60 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href={listHref}
          className="mb-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Open Complaints
        </Link>

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xl shadow-slate-200/60">
          <header className="relative overflow-hidden border-b border-violet-100 bg-gradient-to-r from-violet-50 via-white to-indigo-50 px-5 py-6 sm:px-8 sm:py-7">
            <div className="absolute -right-12 -top-20 h-56 w-56 rounded-full bg-violet-200/30 blur-3xl" />
            <div className="relative flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-700 text-white shadow-lg shadow-violet-200">
                <ClipboardList className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <p className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-violet-700">
                  Service documentation
                </p>
                <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
                  Upload Report
                </h1>
                <p className="mt-1.5 text-sm leading-6 text-slate-600">
                  Add completion details and attach the service report for this visit.
                </p>
              </div>
              <span className="ml-auto hidden shrink-0 rounded-full border border-violet-200 bg-white/80 px-3 py-1.5 text-xs font-bold text-violet-700 sm:inline-flex">
                UPLOAD REPORT
              </span>
            </div>
          </header>

          <form onSubmit={handleSubmit} className="space-y-6 p-4 sm:space-y-7 sm:p-8">
            {service ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3 sm:px-5">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Service details</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Confirm the service information before submitting.
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                    {service.status || "—"}
                  </span>
                </div>
                <div className="grid gap-px bg-slate-100 sm:grid-cols-2">
                  <div className="flex min-w-0 items-center gap-3 bg-white p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                      <Hash className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">Service ID</p>
                      <p className="truncate text-sm font-bold text-slate-900">
                        {service.service_id}
                      </p>
                    </div>
                  </div>
                  <div className="flex min-w-0 items-center gap-3 bg-white p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                      <ClipboardList className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">Service type</p>
                      <p className="truncate text-sm font-bold text-slate-900">
                        {service.service_type || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex min-w-0 items-center gap-3 bg-white p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <PackageCheck className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">Serial number</p>
                      <p className="truncate text-sm font-bold text-slate-900">
                        {service.serial_number || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex min-w-0 items-center gap-3 bg-white p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                      <MessageSquareText className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">Complaint</p>
                      <p className="truncate text-sm font-bold text-slate-900">
                        {service.complaint_summary || "—"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Dates */}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                <span className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-violet-600" />
                  Date for Submit
                </span>
                <input
                  type="date"
                  value={submitDate}
                  readOnly
                  className={`${inputClass} cursor-not-allowed bg-slate-100 text-slate-500`}
                />
                <span className="mt-1.5 block text-xs font-normal text-slate-500">
                  Auto-filled with today&apos;s date
                </span>
              </label>
              <label className={labelClass}>
                <span className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-violet-600" />
                  Completion Date <span className="text-rose-500">*</span>
                </span>
                <input
                  type="date"
                  required
                  value={completionDate}
                  onChange={(e) => setCompletionDate(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            <div className="sm:w-1/2">
              <label className={labelClass}>
                Completed By
                <select
                  name="completed_by"
                  value={completedBy}
                  onChange={(e) => setCompletedBy(e.target.value)}
                  className={inputClass}
                >
                  <option value="">
                    {engineersLoading
                      ? "Loading active engineers..."
                      : engineersLoadFailed
                        ? "Could not load engineers"
                        : "Select service engineer"}
                  </option>
                  {engineers.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Step Videos */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                    <Video className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Step Videos</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Add a video for each service stage, when available.
                    </p>
                  </div>
                </div>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 sm:justify-start">
                  <span>Step videos?</span>
                  <select
                    value={stepVideosEnabled}
                    onChange={(e) => setStepVideosEnabled(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Select</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </label>
              </div>
              {stepVideosEnabled === "yes" ? (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  {STEP_DEFS.map((step, idx) => {
                    const val = stepVideos[step.key];
                    return (
                      <div
                        key={step.key}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-violet-200 hover:bg-white sm:p-4"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-xs font-bold text-violet-700">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 flex-1 text-sm font-semibold leading-5 text-slate-800">
                            {step.title}
                          </span>
                          <div className="flex shrink-0 items-center gap-1 rounded-lg bg-white p-1 ring-1 ring-slate-200">
                            <button
                              type="button"
                              onClick={() => updateStepDone(step.key, "yes")}
                              className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition ${
                                val.done === "yes"
                                  ? "bg-emerald-600 text-white shadow-sm"
                                  : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                              }`}
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => updateStepDone(step.key, "no")}
                              className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition ${
                                val.done === "no"
                                  ? "bg-rose-600 text-white shadow-sm"
                                  : "text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                              }`}
                            >
                              No
                            </button>
                          </div>
                        </div>

                        {val.done === "yes" ? (
                          <div className="mt-3 space-y-3">
                            {val.url ? (
                              <div className="space-y-2">
                                <video
                                  src={val.url}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="max-h-64 w-full rounded-lg bg-black"
                                />
                                <a
                                  href={val.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-semibold text-violet-700 hover:underline"
                                >
                                  Open video in new tab
                                </a>
                              </div>
                            ) : null}
                            <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-violet-300 bg-violet-50/70 px-3 py-5 text-sm font-semibold text-violet-800 transition hover:border-violet-400 hover:bg-violet-100/70">
                              {uploadingStep === step.key ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                              ) : (
                                <Video className="h-5 w-5" />
                              )}
                              {uploadingStep === step.key
                                ? "Uploading..."
                                : val.url
                                  ? "Replace video"
                                  : "Choose / Record video"}
                              <input
                                type="file"
                                accept="video/*"
                                capture="environment"
                                className="hidden"
                                disabled={uploadingStep === step.key}
                                onChange={(e) =>
                                  handleStepVideoUpload(step.key, e.target.files?.[0])
                                }
                              />
                            </label>
                          </div>
                        ) : val.done === "no" ? (
                          <p className="mt-2 text-xs font-medium text-slate-400">
                            Skipped — moving to next step.
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {/* Spare Replace */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <PackageCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Spare Replace</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Select any parts replaced during the service.
                    </p>
                  </div>
                </div>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 sm:justify-start">
                  <span>Spare replaced?</span>
                  <select
                    value={spareReplaced}
                    onChange={(e) => setSpareReplaced(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Select</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </label>
              </div>

              {spareReplaced === "yes" ? (
                <div className="space-y-4 border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Select replaced parts
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {SPARE_PARTS_OPTIONS.filter((p) => p !== "Other").map((part) => (
                      <label
                        key={part}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${
                          spareParts.includes(part)
                            ? "border-emerald-300 bg-emerald-50 shadow-sm"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={spareParts.includes(part)}
                          onChange={() => toggleSparePart(part)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span
                          className={`text-sm ${
                            spareParts.includes(part)
                              ? "font-semibold text-emerald-800"
                              : "text-slate-700"
                          }`}
                        >
                          {part}
                        </span>
                      </label>
                    ))}
                  </div>
                  <label className={labelClass}>
                    Other spare part
                    <span className="mt-1 block text-xs font-normal text-slate-500">
                      Add a part name if it is not listed above.
                    </span>
                    <input
                      type="text"
                      value={otherSpare}
                      onChange={(e) => setOtherSpare(e.target.value)}
                      placeholder="Enter other spare part name"
                      className={inputClass}
                    />
                  </label>
                </div>
              ) : null}
            </div>

            {/* Upload Report */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <FileUp className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Upload the Report</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Attach an image or PDF. Maximum file size: 25 MB.
                  </p>
                </div>
              </div>
              {reportFileUrl && !reportFile ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3">
                  <p className="text-sm font-semibold text-emerald-800">Current report attached</p>
                  <a
                    href={reportFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
                  >
                    View report <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : null}
              {reportPreview ? (
                reportPreview.endsWith(".pdf") || reportFile?.type === "application/pdf" ? (
                  <iframe
                    src={reportPreview}
                    title="Report preview"
                    className="h-64 w-full rounded-lg border border-slate-200"
                  />
                ) : (
                  <img
                    src={reportPreview}
                    alt="Report preview"
                    className="max-h-64 w-auto rounded-lg border border-slate-200"
                  />
                )
              ) : null}
              <label className="group flex w-full cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-violet-200 bg-violet-50/60 px-4 py-7 text-sm text-violet-900 transition hover:border-violet-400 hover:bg-violet-50">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-violet-700 shadow-sm ring-1 ring-violet-100 transition group-hover:scale-105">
                  {reportUploading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <FileUp className="h-5 w-5" />
                  )}
                </span>
                {reportUploading ? (
                  <span className="font-semibold">Uploading report...</span>
                ) : reportFile ? (
                  <span className="max-w-full truncate font-semibold">{reportFile.name}</span>
                ) : (
                  <>
                    <span className="font-semibold">Choose a report file</span>
                    <span className="text-xs text-slate-500">PDF, JPG, PNG, WEBP, GIF or BMP</span>
                  </>
                )}
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  disabled={reportUploading}
                  onChange={handleReportFileChange}
                />
              </label>
              {reportFile ? (
                <button
                  type="button"
                  onClick={() => {
                    setReportFile(null);
                    setReportPreview("");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800"
                >
                  <X className="h-3 w-3" /> Remove selected file
                </button>
              ) : null}
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <MessageSquareText className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Remark</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Add an additional note for this report.
                  </p>
                </div>
              </div>
              <div>
                <label className={labelClass}>
                  Remark
                  <textarea
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    maxLength={5000}
                    rows={3}
                    placeholder="Enter a remark for this report"
                    className={inputClass}
                  />
                </label>
              </div>
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
              >
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{error}</p>
              </div>
            ) : null}
            {saved ? (
              <p
                role="status"
                className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
              >
                <Check className="h-4 w-4 shrink-0" />
                Report saved successfully. Service marked as COMPLETED.
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">
                Fields marked <span className="font-bold text-rose-500">*</span> are required.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={saving || reportUploading}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-violet-200 transition hover:-translate-y-0.5 hover:bg-violet-800 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {saving ? "Saving..." : "Save Report"}
                </button>
                <Link
                  href={listHref}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                >
                  Cancel
                </Link>
              </div>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
