"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { ChevronLeft, Download, FileUp, Pencil, Play, Square, Video } from "lucide-react";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { generateServiceReportPDF, downloadPDF } from "@/utils/pdfGenerator";
import {
  GOOGLE_FEEDBACK_COLLECTED_YES_NO,
  GOOGLE_FEEDBACK_COLLECTION_WHEN_YES,
  canShowInstallationManualBackofficeFields,
  inferGoogleFeedbackCollectedYesNo,
  normalizeGoogleFeedbackCollection,
} from "@/lib/installationManualReportMeta";
import {
  buildPrefilledInstallationReportPdfPayload,
  installationReportPdfFilename,
} from "@/lib/buildServiceReportPdfPayload";
import { isInstallationByVideoMetaSaved } from "@/components/services/installationReportMakeShared";

const RECORDING_DURATION = 45;

function uploadWithProgress(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.message || "Could not save."));
    };
    xhr.onerror = () => reject(new Error("Could not save."));
    xhr.send(formData);
  });
}

function ymdForInput(value) {
  if (!value) return "";
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

function attachmentUrl(name) {
  return `/attachments/${String(name).trim()}`;
}

function isImageAttachment(name) {
  return /\.(jpe?g|png|webp|gif)$/i.test(String(name).trim());
}

function isPdfAttachment(name) {
  return /\.pdf$/i.test(String(name).trim());
}

export default function InstallationCompletionVideoPage() {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const serviceId = params?.service_id;
  const dashboardBase = pathname?.split("/").filter(Boolean)[0] || "user-dashboard";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [preview, setPreview] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [downloadingBlank, setDownloadingBlank] = useState(false);
  const [manualFile, setManualFile] = useState(null);
  const [manualUploading, setManualUploading] = useState(false);
  const [manualProgress, setManualProgress] = useState(0);
  const [viewerRole, setViewerRole] = useState("");
  const [installationCompletionDate, setInstallationCompletionDate] = useState("");
  const [completedByServiceEngineer, setCompletedByServiceEngineer] = useState("");
  const [googleFeedbackCollected, setGoogleFeedbackCollected] = useState("");
  const [googleFeedbackCollection, setGoogleFeedbackCollection] = useState("");
  const [googleFeedbackFile, setGoogleFeedbackFile] = useState(null);
  const [existingGoogleFeedbackProof, setExistingGoogleFeedbackProof] = useState("");
  const [serviceEngineerOptions, setServiceEngineerOptions] = useState([]);
  const videoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const chunksRef = useRef([]);

  const reportHref = `/${dashboardBase}/complete-service/${serviceId}`;
  const listHref =
    dashboardBase === "admin-dashboard"
      ? "/admin-dashboard/service-before-installation/open-installation?openInstallationBucket=delivered_pending"
      : `/${dashboardBase}/view_service_reports`;

  const goToReport = useCallback(() => {
    router.replace(reportHref);
  }, [router, reportHref]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    let redirected = false;
    try {
      const res = await fetch(`/api/service-report-steps/${serviceId}`, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || "Failed to load service");
      if (String(body.service?.service_type || "").trim().toUpperCase() !== "INSTALLATION") {
        redirected = true;
        router.replace(reportHref);
        return;
      }
      const role = String(body.viewer?.role || "").trim().toUpperCase();
      setViewerRole(role);
      const svc = body.service || {};
      setInstallationCompletionDate(
        ymdForInput(svc.installation_completion_date) ||
          ymdForInput(svc.completed_date) ||
          todayYmd(),
      );
      const defaultEngineer =
        String(svc.completed_by_service_engineer || svc.assigned_to || "").trim();
      setCompletedByServiceEngineer(
        defaultEngineer && defaultEngineer !== "NOT ASSIGNED" ? defaultEngineer : "",
      );
      const collectionNorm =
        normalizeGoogleFeedbackCollection(svc.google_feedback_collection) || "";
      const yesNo = inferGoogleFeedbackCollectedYesNo(
        collectionNorm,
        svc.google_feedback_collected,
      );
      setGoogleFeedbackCollected(yesNo);
      setGoogleFeedbackCollection(
        yesNo === "no" ? "" : collectionNorm === "not_collected" ? "" : collectionNorm,
      );
      setExistingGoogleFeedbackProof(String(svc.google_feedback_proof || "").trim());
      setGoogleFeedbackFile(null);
      setData(body);
    } catch (err) {
      setError(err.message || "Failed to load service");
    } finally {
      if (!redirected) setLoading(false);
    }
  }, [serviceId, router, reportHref]);

  useEffect(() => {
    if (serviceId) load();
  }, [serviceId, load]);

  const showManualBackofficeFields = canShowInstallationManualBackofficeFields(viewerRole);
  useEffect(() => {
    if (!showManualBackofficeFields) {
      setServiceEngineerOptions([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/service-engineers/active", { cache: "no-store" });
        const body = await res.json();
        let names = body.users?.map((u) => u.username).filter(Boolean) || [];
        const current = completedByServiceEngineer;
        if (current && !names.includes(current)) {
          names = [current, ...names];
        }
        const assigned = String(data?.service?.assigned_to || "").trim();
        if (
          assigned &&
          assigned !== "NOT ASSIGNED" &&
          !names.includes(assigned)
        ) {
          names = [assigned, ...names];
        }
        if (!cancelled) setServiceEngineerOptions(names);
      } catch {
        if (!cancelled) setServiceEngineerOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showManualBackofficeFields, data?.service?.assigned_to, completedByServiceEngineer]);

  const downloadBlankReport = async () => {
    if (!data?.service) return;
    setDownloadingBlank(true);
    setError("");
    try {
      const { pdfData, productData, installData, trainees, isInstallationLayout } =
        buildPrefilledInstallationReportPdfPayload(
          data.service,
          data.product,
        );
      const pdf = await generateServiceReportPDF(
        pdfData,
        productData,
        installData,
        trainees,
        { isInstallationLayout },
      );
      downloadPDF(
        pdf,
        installationReportPdfFilename(
          data.service.service_id,
          isInstallationLayout,
        ),
      );
    } catch (err) {
      setError(err.message || "Could not generate blank report.");
    } finally {
      setDownloadingBlank(false);
    }
  };

  const onPickGoogleFeedbackFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const ok =
      file.type === "application/pdf" ||
      file.type.startsWith("image/") ||
      /\.(pdf|jpe?g|png|webp)$/i.test(file.name);
    if (!ok) {
      setError("Choose a PDF or image for Google feedback proof.");
      event.target.value = "";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("Maximum file size is 25 MB.");
      event.target.value = "";
      return;
    }
    setError("");
    setGoogleFeedbackFile(file);
  };

  const onPickManualFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const ok =
      file.type === "application/pdf" ||
      file.type.startsWith("image/") ||
      /\.(pdf|jpe?g|png|webp)$/i.test(file.name);
    if (!ok) {
      setError("Choose a PDF or image file.");
      event.target.value = "";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("Maximum file size is 25 MB.");
      event.target.value = "";
      return;
    }
    setError("");
    setManualFile(file);
  };

  const uploadManualReport = async () => {
    if (!manualFile) return;
    if (showManualBackofficeFields) {
      if (!installationCompletionDate.trim()) {
        setError("Installation completion date is required.");
        return;
      }
      if (!completedByServiceEngineer.trim()) {
        setError("Select completed by service engineer.");
        return;
      }
      if (!googleFeedbackCollected) {
        setError("Select Yes or No for Google feedback collected.");
        return;
      }
      if (googleFeedbackCollected === "yes" && !googleFeedbackCollection) {
        setError("Select Google feedback collection status.");
        return;
      }
      if (
        googleFeedbackCollected === "yes" &&
        !googleFeedbackFile &&
        !existingGoogleFeedbackProof
      ) {
        setError("Upload Google feedback proof (mandatory when Yes).");
        return;
      }
    }
    setManualUploading(true);
    setManualProgress(0);
    setError("");
    try {
      const formData = new FormData();
      formData.append("action", "manual_installation_report");
      formData.append("file", manualFile);
      if (showManualBackofficeFields) {
        formData.append("installation_completion_date", installationCompletionDate);
        formData.append(
          "completed_by_service_engineer",
          completedByServiceEngineer.trim(),
        );
        formData.append("google_feedback_collected", googleFeedbackCollected);
        formData.append(
          "google_feedback_collection",
          googleFeedbackCollected === "no" ? "not_collected" : googleFeedbackCollection,
        );
        if (googleFeedbackCollected === "yes" && googleFeedbackFile) {
          formData.append("google_feedback_file", googleFeedbackFile);
        }
      }
      await uploadWithProgress(
        `/api/service-report-steps/${serviceId}`,
        formData,
        setManualProgress,
      );
      goToReport();
    } catch (err) {
      setError(err.message || "Could not upload report.");
    } finally {
      setManualUploading(false);
      setManualProgress(0);
    }
  };

  const startRecording = async () => {
    try {
      setError("");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      chunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "video/webm" });
        setRecordedBlob(blob);
        setPreview(URL.createObjectURL(blob));
        streamRef.current?.getTracks().forEach((track) => track.stop());
      };
      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerIntervalRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          const next = prev + 1;
          if (next >= RECORDING_DURATION) {
            mediaRecorder.stop();
            setIsRecording(false);
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
            return RECORDING_DURATION;
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      setError(err.message || "Could not access camera.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }
  };

  const onPickFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|mov|webm|3gp|mkv|m4v|avi)$/i.test(file.name)) {
      setError("Choose a video file.");
      event.target.value = "";
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      setError("Video is too large. Maximum size is 200 MB.");
      event.target.value = "";
      return;
    }
    setError("");
    setRecordedBlob(file);
    setPreview(URL.createObjectURL(file));
  };

  const saveVideo = async () => {
    if (!recordedBlob) return;
    setError("");
    setIsSaving(true);
    setUploadProgress(0);
    try {
      const formData = new FormData();
      formData.append("action", "installation_completion_video");
      formData.append("file", recordedBlob, "installation-completion.webm");
      await uploadWithProgress(
        `/api/service-report-steps/${serviceId}`,
        formData,
        setUploadProgress,
      );
      goToReport();
    } catch (err) {
      setError(err.message || "Could not save video.");
    } finally {
      setIsSaving(false);
      setUploadProgress(0);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-4 sm:p-6">
        <p className="text-sm text-gray-500">Loading service...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl p-4 sm:p-6">
        <p className="text-sm text-red-600">{error || "Service not found."}</p>
        <Link
          href={listHref}
          className="mt-3 inline-flex items-center gap-1 text-sm text-blue-700 hover:underline"
        >
          <ChevronLeft className="h-4 w-4" />
          Service Records
        </Link>
      </div>
    );
  }

  const rawInstallationReport = String(data?.service?.installation_report || "").trim();
  const uploadedReports =
    rawInstallationReport && rawInstallationReport !== "uploadFO"
      ? rawInstallationReport
          .split(",")
          .map((f) => f.trim())
          .filter(Boolean)
      : [];
  const hasUploadedVideo = Boolean(String(data?.steps?.video_completion || "").trim());
  const hasUploadedReport = uploadedReports.length > 0;
  const byVideoPrefillDone = isInstallationByVideoMetaSaved(data?.service);

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <Link
        href={listHref}
        className="mb-4 inline-flex items-center gap-1 text-sm text-blue-700 hover:underline"
      >
        <ChevronLeft className="h-4 w-4" />
        Service Records
      </Link>

      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <h1 className="text-xl font-semibold text-gray-900 sm:text-2xl">
          Installation Completion Video
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          {byVideoPrefillDone
            ? "By-video details are saved. Finish the manual service report below."
            : "Save completion video or upload a manual report — either one opens the service report."}
        </p>
        {data?.service && (
          <div className="mt-4 grid gap-2 text-sm text-gray-700 sm:grid-cols-2">
            <p>
              <span className="font-medium text-gray-500">Service ID:</span> {data.service.service_id}
            </p>
            <p>
              <span className="font-medium text-gray-500">Status:</span>{" "}
              <span
                className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${
                  String(data.service.status).toUpperCase() === "COMPLETED"
                    ? "bg-green-100 text-green-800"
                    : "bg-blue-100 text-blue-800"
                }`}
              >
                {data.service.status || "—"}
              </span>
            </p>
            <p>
              <span className="font-medium text-gray-500">Serial:</span> {data.service.serial_number || "—"}
            </p>
            <p>
              <span className="font-medium text-gray-500">Type:</span> {data.service.service_type || "—"}
            </p>
            <p className="sm:col-span-2">
              <span className="font-medium text-gray-500">Machine:</span> {data.service.complaint_summary || "—"}
            </p>
          </div>
        )}
      </div>

      {uploadedReports.length > 0 && (
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-semibold text-gray-900">Uploaded report</h2>
          <p className="mt-1 text-sm text-gray-500">
            This report is already uploaded for this service.
          </p>
          <div className="mt-4 space-y-4">
            {uploadedReports.map((name) => (
              <div key={name} className="rounded-lg border border-gray-200 p-3">
                {isImageAttachment(name) ? (
                  <a href={attachmentUrl(name)} target="_blank" rel="noopener noreferrer">
                    <img
                      src={attachmentUrl(name)}
                      alt={name}
                      className="mx-auto h-auto max-h-96 w-auto rounded-md border border-gray-100"
                    />
                  </a>
                ) : isPdfAttachment(name) ? (
                  <iframe
                    src={attachmentUrl(name)}
                    title={name}
                    className="h-96 w-full rounded-md border border-gray-100"
                  />
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <a
                    href={attachmentUrl(name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    <Download className="h-4 w-4" />
                    Open / Download
                  </a>
                  <span className="break-all text-xs text-gray-500">{name}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {byVideoPrefillDone ? (
        <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4 shadow-sm sm:p-5">
          <p className="text-sm text-blue-900">
            On-site video and upload-report steps are not needed — you already completed the by-video
            form.
          </p>
          <Link
            href={reportHref}
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-violet-700"
          >
            <Pencil className="h-4 w-4" />
            Continue to manual report
          </Link>
        </div>
      ) : (
      <>
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
        {hasUploadedVideo ? (
          <p className="text-sm font-medium text-emerald-700">Uploaded</p>
        ) : (
        <>
        <div className="mb-6">
          {isRecording || !recordedBlob ? (
            <div className="relative w-full overflow-hidden rounded-lg bg-black">
              <video ref={videoRef} autoPlay playsInline className="h-auto max-h-96 w-full" />
              {isRecording && (
                <div className="absolute right-4 top-4 flex animate-pulse items-center gap-2 rounded-full bg-red-600 px-3 py-1 text-sm font-semibold text-white">
                  <span className="h-2 w-2 rounded-full bg-white" />
                  Recording: {formatTime(recordingTime)}
                </div>
              )}
            </div>
          ) : (
            <video src={preview} controls className="h-auto max-h-96 w-full rounded-lg bg-black" />
          )}
        </div>

        {!recordedBlob ? (
          <div className="space-y-4">
            {!isRecording ? (
              <>
                <button
                  type="button"
                  onClick={startRecording}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <Play className="h-5 w-5" />
                  Start Recording (45 seconds)
                </button>
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-200" />
                  </div>
                  <div className="relative flex justify-center text-sm">
                    <span className="bg-white px-2 text-gray-500">or</span>
                  </div>
                </div>
                <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-green-300 bg-green-50 px-3 py-5 text-sm text-green-800 hover:bg-green-100">
                  <Video className="h-5 w-5" />
                  Upload Video
                  <input type="file" accept="video/*" className="hidden" onChange={onPickFile} />
                </label>
              </>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                disabled={recordingTime < 5}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-3 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                <Square className="h-5 w-5" />
                Stop Recording ({formatTime(recordingTime)} / {formatTime(RECORDING_DURATION)})
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-lg border border-green-200 bg-green-50 p-3">
              <p className="text-sm font-medium text-green-800">✓ Video ready</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRecordedBlob(null);
                setPreview(null);
                setRecordingTime(0);
              }}
              className="w-full rounded-lg bg-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-300"
            >
              Choose Another
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={saveVideo}
              className="w-full rounded-lg bg-purple-600 px-4 py-3 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-60"
            >
              {isSaving ? `Uploading ${uploadProgress}%` : "Save video & open report"}
            </button>
          </div>
        )}
        </>
        )}
      </div>

      <div className="relative my-8">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200" />
        </div>
        <div className="relative flex justify-center text-sm">
          <span className="bg-gray-50 px-3 text-gray-500">Manual report</span>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm sm:p-6">
        {hasUploadedReport ? (
          <div className="space-y-3">
            <p className="text-sm font-medium text-emerald-700">Uploaded</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={reportHref}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
              >
                <Pencil className="h-4 w-4" />
                Fill report
              </Link>
            </div>
          </div>
        ) : (
        <>
        <h2 className="text-lg font-semibold text-gray-900">Print &amp; fill report</h2>
        <p className="mt-1 text-sm text-gray-600">
          Download the same installation report PDF as complete-service (customer &amp; product
          prefilled), fill on site, then upload scan/photo.
        </p>
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={downloadBlankReport}
            disabled={downloadingBlank}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm font-medium hover:bg-gray-50 disabled:opacity-60"
          >
            <Download className="h-5 w-5" />
            {downloadingBlank ? "Preparing PDF…" : "Download installation report (PDF)"}
          </button>
          <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3 py-5 text-sm text-amber-900 hover:bg-amber-100">
            <FileUp className="h-5 w-5" />
            {manualFile ? manualFile.name : "Choose filled report (PDF or image)"}
            <input type="file" accept=".pdf,image/*" className="hidden" onChange={onPickManualFile} />
          </label>
          {showManualBackofficeFields ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Installation details
              </p>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Installation completion date <span className="text-red-500">*</span>
                </span>
                <TypeableDateFilterInput
                  value={installationCompletionDate}
                  onChange={setInstallationCompletionDate}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Completed by service engineer <span className="text-red-500">*</span>
                </span>
                <select
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={completedByServiceEngineer}
                  onChange={(e) => setCompletedByServiceEngineer(e.target.value)}
                >
                  <option value="">Select engineer</option>
                  {serviceEngineerOptions.length > 0 ? (
                    serviceEngineerOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))
                  ) : (
                    <option disabled>Loading engineers…</option>
                  )}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-gray-700">
                  Google feedback collected? <span className="text-red-500">*</span>
                </span>
                <select
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={googleFeedbackCollected}
                  onChange={(e) => {
                    const v = e.target.value;
                    setGoogleFeedbackCollected(v);
                    if (v !== "yes") {
                      setGoogleFeedbackCollection("");
                      setGoogleFeedbackFile(null);
                    }
                  }}
                >
                  {GOOGLE_FEEDBACK_COLLECTED_YES_NO.map((opt) => (
                    <option key={opt.value || "select"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              {googleFeedbackCollected === "yes" ? (
                <>
                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-gray-700">
                      Google feedback collection <span className="text-red-500">*</span>
                    </span>
                    <select
                      className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                      value={googleFeedbackCollection}
                      onChange={(e) => setGoogleFeedbackCollection(e.target.value)}
                    >
                      {GOOGLE_FEEDBACK_COLLECTION_WHEN_YES.map((opt) => (
                        <option key={opt.value || "select"} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="space-y-2">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Upload Google feedback proof <span className="text-red-500">*</span>
                  </span>
                  <p className="text-xs text-gray-500">
                    Screenshot or photo of collected Google review/feedback (PDF or image).
                  </p>
                  {existingGoogleFeedbackProof && !googleFeedbackFile ? (
                    <p className="text-xs text-emerald-700">
                      Saved:{" "}
                      <a
                        href={`/attachments/${existingGoogleFeedbackProof}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium underline"
                      >
                        View current file
                      </a>
                    </p>
                  ) : null}
                  <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-violet-300 bg-violet-50 px-3 py-4 text-sm text-violet-900 hover:bg-violet-100">
                    <FileUp className="h-5 w-5" />
                    {googleFeedbackFile
                      ? googleFeedbackFile.name
                      : "Choose Google feedback file (PDF or image)"}
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      className="hidden"
                      onChange={onPickGoogleFeedbackFile}
                    />
                  </label>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
          {manualFile && (
            <button
              type="button"
              disabled={manualUploading}
              onClick={uploadManualReport}
              className="w-full rounded-lg bg-amber-600 px-4 py-3 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {manualUploading
                ? `Uploading ${manualProgress}%`
                : "Upload manual report & open report"}
            </button>
          )}
        </div>
        </>
        )}
      </div>
      </>
      )}
    </div>
  );
}
