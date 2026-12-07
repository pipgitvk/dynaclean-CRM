"use client";

import { FileUp } from "lucide-react";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import {
  GOOGLE_FEEDBACK_COLLECTED_YES_NO,
  INSTALLATION_OUTCOME_OPTIONS,
} from "@/lib/installationManualReportMeta";
import { todayYmd } from "@/components/services/installationReportMakeShared";

export default function InstallationReportSharedFields({
  autoDate = todayYmd(),
  completedByServiceEngineer,
  onCompletedByChange,
  serviceEngineerOptions,
  installationCompletionDate,
  onCompletedDateChange,
  showInstallationStatus = false,
  installationOutcome = "",
  onInstallationOutcomeChange,
  googleFeedbackCollected,
  onGoogleFeedbackChange,
  googleFeedbackFile,
  existingGoogleFeedbackProof,
  onPickGoogleFeedbackFile,
}) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">Auto date</span>
        <input
          type="text"
          readOnly
          value={autoDate}
          className="w-full cursor-not-allowed rounded-md border border-gray-200 bg-gray-100 px-3 py-2 text-sm text-gray-700"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">
          Completed by <span className="text-red-500">*</span>
        </span>
        <select
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
          value={completedByServiceEngineer}
          onChange={(e) => onCompletedByChange(e.target.value)}
        >
          <option value="">Select engineer</option>
          {serviceEngineerOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">
          Completed date <span className="text-red-500">*</span>
        </span>
        <TypeableDateFilterInput
          value={installationCompletionDate}
          onChange={onCompletedDateChange}
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
        />
      </label>
      {showInstallationStatus ? (
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Installation status <span className="text-red-500">*</span>
          </span>
          <select
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
            value={installationOutcome}
            onChange={(e) => onInstallationOutcomeChange(e.target.value)}
          >
            {INSTALLATION_OUTCOME_OPTIONS.map((opt) => (
              <option key={opt.value || "select"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">
          Google feedback <span className="text-red-500">*</span>
        </span>
        <select
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
          value={googleFeedbackCollected}
          onChange={(e) => onGoogleFeedbackChange(e.target.value)}
        >
          {GOOGLE_FEEDBACK_COLLECTED_YES_NO.map((opt) => (
            <option key={opt.value || "select"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>
      {googleFeedbackCollected === "yes" ? (
        <div className="space-y-2">
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Image upload <span className="text-red-500">*</span>
          </span>
          {existingGoogleFeedbackProof && !googleFeedbackFile ? (
            <p className="text-xs text-emerald-700">
              Saved:{" "}
              <a
                href={`/attachments/${existingGoogleFeedbackProof}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline"
              >
                View file
              </a>
            </p>
          ) : null}
          <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-violet-300 bg-violet-50 px-3 py-4 text-sm text-violet-900 hover:bg-violet-100">
            <FileUp className="h-5 w-5" />
            {googleFeedbackFile ? googleFeedbackFile.name : "Choose image or PDF"}
            <input
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              onChange={onPickGoogleFeedbackFile}
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}