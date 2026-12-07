"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import InstallationReportSharedFields from "@/components/services/InstallationReportSharedFields";
import {
  appendInstallationReportMetaForm,
  uploadWithProgress,
  useInstallationReportDashboardContext,
  useInstallationReportServiceLoad,
  validateSharedReportMeta,
  isInstallationByVideoMetaSaved,
} from "@/components/services/installationReportMakeShared";

export default function InstallationReportByVideoPage() {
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

  const [installationOutcome, setInstallationOutcome] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const byVideoAlreadySaved = isInstallationByVideoMetaSaved(data?.service);

  useEffect(() => {
    if (!loading && byVideoAlreadySaved) {
      router.replace(reportHref);
    }
  }, [loading, byVideoAlreadySaved, router, reportHref]);

  const onPickGoogleFeedbackFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setGoogleFeedbackFile(file);
    setError("");
  };

  const validate = () => {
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
      return false;
    }
    if (!installationOutcome) {
      setError("Select installation status.");
      return false;
    }
    return true;
  };

  const saveAndOpenReport = async () => {
    if (!validate()) return;
    setIsSaving(true);
    setUploadProgress(0);
    setError("");
    try {
      const formData = new FormData();
      formData.append("action", "installation_by_video_meta");
      appendInstallationReportMetaForm(formData, {
        reportFlow: "video",
        installationCompletionDate,
        completedByServiceEngineer,
        googleFeedbackCollected,
        googleFeedbackCollection,
        googleFeedbackFile,
        installationOutcome,
      });
      await uploadWithProgress(
        `/api/service-report-steps/${serviceId}`,
        formData,
        setUploadProgress,
      );
      router.replace(reportHref);
    } catch (err) {
      setError(err.message || "Could not save.");
    } finally {
      setIsSaving(false);
      setUploadProgress(0);
    }
  };

  if (loading || byVideoAlreadySaved) {
    return (
      <div className="mx-auto max-w-lg p-4">
        <p className="text-sm text-gray-500">
          {byVideoAlreadySaved ? "Opening manual report…" : "Loading…"}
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
      <h1 className="text-xl font-semibold text-gray-900">By video</h1>
      <p className="text-sm text-gray-600">
        Enter installation details, then continue to the manual service report.
      </p>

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
        showInstallationStatus
        installationOutcome={installationOutcome}
        onInstallationOutcomeChange={setInstallationOutcome}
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

      <button
        type="button"
        disabled={isSaving}
        onClick={saveAndOpenReport}
        className="w-full rounded-lg bg-violet-600 px-4 py-3 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-60"
      >
        {isSaving ? `Saving ${uploadProgress}%` : "Continue to manual report"}
      </button>
    </div>
  );
}