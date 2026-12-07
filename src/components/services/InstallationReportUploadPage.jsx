"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, FileUp } from "lucide-react";
import InstallationReportSharedFields from "@/components/services/InstallationReportSharedFields";
import {
  appendInstallationReportMetaForm,
  uploadWithProgress,
  useInstallationReportDashboardContext,
  useInstallationReportServiceLoad,
  validateSharedReportMeta,
  isInstallationByVideoMetaSaved,
  isInstallationUploadPrefillSaved,
} from "@/components/services/installationReportMakeShared";

export default function InstallationReportUploadPage() {
  const params = useParams();
  const router = useRouter();
  const serviceId = params?.service_id;
  const { listHref, dashboardBase } = useInstallationReportDashboardContext();
  const reportHref = `/${dashboardBase}/complete-service/${serviceId}`;

  const {
    data,
    loading,
    error,
    setError,
    installationCompletionDate,
    setInstallationCompletionDate,
    completedByServiceEngineer,
    setCompletedByServiceEngineer,
    googleFeedbackCollected,
    setGoogleFeedbackCollected,
    googleFeedbackCollection,
    setGoogleFeedbackCollection,
    googleFeedbackFile,
    setGoogleFeedbackFile,
    existingGoogleFeedbackProof,
    serviceEngineerOptions,
  } = useInstallationReportServiceLoad(serviceId);

  const [reportFile, setReportFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const byVideoBlocking = isInstallationByVideoMetaSaved(data?.service);
  const uploadAlreadySaved = isInstallationUploadPrefillSaved(data?.service);
  const shouldRedirect = byVideoBlocking || uploadAlreadySaved;

  useEffect(() => {
    if (!loading && shouldRedirect) {
      router.replace(reportHref);
    }
  }, [loading, shouldRedirect, router, reportHref]);

  const onPickReport = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const ok =
      file.type === "application/pdf" ||
      file.type.startsWith("image/") ||
      /\.(pdf|jpe?g|png|webp)$/i.test(file.name);
    if (!ok) {
      setError("Upload a PDF or image.");
      event.target.value = "";
      return;
    }
    setReportFile(file);
    setError("");
  };

  const onPickGoogleFeedbackFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setGoogleFeedbackFile(file);
    setError("");
  };

  const submit = async () => {
    if (!reportFile) {
      setError("Upload report is required.");
      return;
    }
    if (
      !validateSharedReportMeta({
        setError,
        installationCompletionDate,
        completedByServiceEngineer,
        googleFeedbackCollected,
        googleFeedbackFile,
        existingGoogleFeedbackProof,
      })
    ) {
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    setError("");
    try {
      const formData = new FormData();
      formData.append("action", "manual_installation_report");
      formData.append("file", reportFile);
      appendInstallationReportMetaForm(formData, {
        reportFlow: "upload",
        installationCompletionDate,
        completedByServiceEngineer,
        googleFeedbackCollected,
        googleFeedbackCollection,
        googleFeedbackFile,
        installationOutcome: "",
      });
      await uploadWithProgress(
        `/api/service-report-steps/${serviceId}`,
        formData,
        setUploadProgress,
      );
      router.replace(reportHref);
    } catch (err) {
      setError(err.message || "Could not upload.");
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  if (loading || shouldRedirect) {
    return (
      <div className="mx-auto max-w-lg p-4">
        <p className="text-sm text-gray-500">
          {shouldRedirect ? "Opening manual report…" : "Loading…"}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 p-4 sm:p-6">
      <Link
        href={listHref}
        className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline"
      >
        <ChevronLeft className="h-4 w-4" />
        Back
      </Link>
      <h1 className="text-xl font-semibold text-gray-900">Upload report</h1>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <InstallationReportSharedFields
        completedByServiceEngineer={completedByServiceEngineer}
        onCompletedByChange={setCompletedByServiceEngineer}
        serviceEngineerOptions={serviceEngineerOptions}
        installationCompletionDate={installationCompletionDate}
        onCompletedDateChange={setInstallationCompletionDate}
        googleFeedbackCollected={googleFeedbackCollected}
        onGoogleFeedbackChange={(v) => {
          setGoogleFeedbackCollected(v);
          if (v !== "yes") {
            setGoogleFeedbackCollection("");
            setGoogleFeedbackFile(null);
          }
        }}
        googleFeedbackFile={googleFeedbackFile}
        existingGoogleFeedbackProof={existingGoogleFeedbackProof}
        onPickGoogleFeedbackFile={onPickGoogleFeedbackFile}
      />

      <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50 px-3 py-6 text-sm text-amber-900 hover:bg-amber-100">
        <FileUp className="h-5 w-5" />
        {reportFile ? reportFile.name : "Upload report"}
        <input type="file" accept=".pdf,image/*" className="hidden" onChange={onPickReport} />
      </label>

      <button
        type="button"
        disabled={uploading}
        onClick={submit}
        className="w-full rounded-lg bg-amber-600 px-4 py-3 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
      >
        {uploading ? `Uploading ${uploadProgress}%` : "Save & fill final report"}
      </button>
    </div>
  );
}