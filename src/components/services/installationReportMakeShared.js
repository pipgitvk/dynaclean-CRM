"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  inferGoogleFeedbackCollectedYesNo,
  normalizeGoogleFeedbackCollection,
} from "@/lib/installationManualReportMeta";

export function uploadWithProgress(url, formData, onProgress) {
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

export function ymdForInput(value) {
  if (!value) return "";
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

/** By-video prefill step already submitted for this installation service. */
export function isInstallationByVideoMetaSaved(service) {
  if (!service) return false;
  if (service.installation_report_by_video?.service_id) return true;
  if (service.installation_by_video_meta_at) return true;
  const outcome = String(service.installation_outcome || "")
    .trim()
    .toLowerCase();
  return outcome === "completed" || outcome === "incompleted";
}

/** Upload-report prefill already saved in installation_report_upload_prefill. */
export function isInstallationUploadPrefillSaved(service) {
  if (!service) return false;
  return Boolean(service.installation_report_upload_prefill?.service_id);
}

export function useInstallationReportDashboardContext() {
  const pathname = usePathname();
  const dashboardBase = pathname?.split("/").filter(Boolean)[0] || "user-dashboard";
  const listHref =
    dashboardBase === "admin-dashboard"
      ? "/admin-dashboard/service-before-installation/open-installation?openInstallationBucket=delivered_pending"
      : `/${dashboardBase}/view_service_reports`;
  return { dashboardBase, listHref };
}

export function useInstallationReportServiceLoad(serviceId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [installationCompletionDate, setInstallationCompletionDate] = useState("");
  const [completedByServiceEngineer, setCompletedByServiceEngineer] = useState("");
  const [googleFeedbackCollected, setGoogleFeedbackCollected] = useState("");
  const [googleFeedbackCollection, setGoogleFeedbackCollection] = useState("");
  const [googleFeedbackFile, setGoogleFeedbackFile] = useState(null);
  const [existingGoogleFeedbackProof, setExistingGoogleFeedbackProof] = useState("");
  const [serviceEngineerOptions, setServiceEngineerOptions] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/service-report-steps/${serviceId}`, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || "Failed to load service");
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
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [serviceId]);

  useEffect(() => {
    if (serviceId) load();
  }, [serviceId, load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/service-engineers/active", { cache: "no-store" });
        const body = await res.json();
        let names = body.users?.map((u) => u.username).filter(Boolean) || [];
        const current = completedByServiceEngineer;
        if (current && !names.includes(current)) names = [current, ...names];
        const assigned = String(data?.service?.assigned_to || "").trim();
        if (assigned && assigned !== "NOT ASSIGNED" && !names.includes(assigned)) {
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
  }, [data?.service?.assigned_to, completedByServiceEngineer]);

  return {
    data,
    loading,
    error,
    setError,
    load,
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
  };
}

export function appendInstallationReportMetaForm(formData, {
  reportFlow,
  installationCompletionDate,
  completedByServiceEngineer,
  googleFeedbackCollected,
  googleFeedbackCollection,
  googleFeedbackFile,
  installationOutcome,
}) {
  formData.append("report_flow", reportFlow);
  formData.append("installation_completion_date", installationCompletionDate);
  formData.append("completed_by_service_engineer", completedByServiceEngineer.trim());
  formData.append("google_feedback_collected", googleFeedbackCollected);
  if (googleFeedbackCollected === "yes") {
    formData.append(
      "google_feedback_collection",
      googleFeedbackCollection || "collected_at_site_by_engineer",
    );
    if (googleFeedbackFile) formData.append("google_feedback_file", googleFeedbackFile);
  }
  if (installationOutcome) {
    formData.append("installation_outcome", installationOutcome);
  }
}

export function validateSharedReportMeta({
  setError,
  installationCompletionDate,
  completedByServiceEngineer,
  googleFeedbackCollected,
  googleFeedbackFile,
  existingGoogleFeedbackProof,
}) {
  if (!installationCompletionDate.trim()) {
    setError("Completed date is required.");
    return false;
  }
  if (!completedByServiceEngineer.trim()) {
    setError("Select completed by.");
    return false;
  }
  if (!googleFeedbackCollected) {
    setError("Select Yes or No for Google feedback.");
    return false;
  }
  if (
    googleFeedbackCollected === "yes" &&
    !googleFeedbackFile &&
    !existingGoogleFeedbackProof
  ) {
    setError("Upload Google feedback image when answer is Yes.");
    return false;
  }
  return true;
}