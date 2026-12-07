"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, FileUp, MapPin, Video, X } from "lucide-react";
import {
  openInstallationMakeReportFlowHref,
  openInstallationServiceReportHref,
} from "@/components/installation/OpenInstallationReportButton";
import { isInstallationByVideoMetaSaved } from "@/components/services/installationReportMakeShared";

const METHODS = [
  {
    id: "site",
    title: "By Site",
    description: "Same on-site flow as today — completion video and manual report.",
    icon: MapPin,
    tone: "violet",
  },
  {
    id: "video",
    title: "By Video",
    description: "Enter completion details and Google feedback, then fill the manual report.",
    icon: Video,
    tone: "blue",
  },
  {
    id: "upload",
    title: "Upload Report",
    description: "Enter completion details, upload a scanned report, then fill the final report.",
    icon: FileUp,
    tone: "amber",
  },
];

function toneClasses(tone) {
  if (tone === "blue") return "border-blue-200 hover:border-blue-400 hover:bg-blue-50";
  if (tone === "amber") return "border-amber-200 hover:border-amber-400 hover:bg-amber-50";
  return "border-violet-200 hover:border-violet-400 hover:bg-violet-50";
}

export default function MakeReportMethodPickerModal({
  open,
  serviceId,
  dashboardBase,
  onClose,
}) {
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [byVideoSaved, setByVideoSaved] = useState(false);

  const id = String(serviceId || "").trim();

  useEffect(() => {
    if (!open || !id) {
      setByVideoSaved(false);
      return;
    }
    let cancelled = false;
    setLoadingMeta(true);
    (async () => {
      try {
        const res = await fetch(`/api/service-report-steps/${id}`, { cache: "no-store" });
        const body = await res.json();
        if (!cancelled && res.ok) {
          setByVideoSaved(isInstallationByVideoMetaSaved(body.service));
        } else if (!cancelled) {
          setByVideoSaved(false);
        }
      } catch {
        if (!cancelled) setByVideoSaved(false);
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, id]);

  if (!open || !id) return null;

  const manualReportHref = openInstallationServiceReportHref(dashboardBase, id);
  const visibleMethods = byVideoSaved
    ? METHODS.filter((m) => m.id === "video")
    : METHODS;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Building2 className="h-5 w-5 text-violet-600" aria-hidden />
              How was the installation done?
            </h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Service ID: <span className="font-mono font-semibold text-violet-800">{id}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-2 p-5">
          {loadingMeta ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : byVideoSaved ? (
            <>
              <p className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-900">
                By-video details are already saved. Continue with the manual service report only.
              </p>
              <Link
                href={manualReportHref}
                onClick={onClose}
                className="flex items-center justify-center rounded-lg bg-violet-600 px-4 py-3 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Continue to manual report
              </Link>
            </>
          ) : (
            visibleMethods.map((method) => {
              const href = openInstallationMakeReportFlowHref(dashboardBase, id, method.id);
              const Icon = method.icon;
              return (
                <Link
                  key={method.id}
                  href={href}
                  onClick={onClose}
                  className={`flex items-start gap-3 rounded-lg border bg-slate-50 px-4 py-3 text-left transition ${toneClasses(method.tone)}`}
                >
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm">
                    <Icon className="h-5 w-5 text-slate-700" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900">{method.title}</span>
                    <span className="mt-0.5 block text-xs text-slate-600">{method.description}</span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-violet-600">Continue</span>
                </Link>
              );
            })
          )}
        </div>

        <div className="flex justify-end border-t px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-300"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}