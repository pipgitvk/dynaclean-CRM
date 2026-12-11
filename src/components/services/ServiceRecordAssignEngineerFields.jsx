"use client";

import { Plus } from "lucide-react";
import {
  SERVICE_ASSIGN_TARGET_INTERNAL,
  SERVICE_ASSIGN_TARGET_NONE,
  SERVICE_ASSIGN_TARGET_THIRD_PARTY,
} from "@/lib/serviceRecordStatusPermissions";

const ASSIGN_TARGET_OPTIONS = [
  { value: SERVICE_ASSIGN_TARGET_NONE, label: "Not assigned" },
  { value: SERVICE_ASSIGN_TARGET_INTERNAL, label: "Service engineer" },
  { value: SERVICE_ASSIGN_TARGET_THIRD_PARTY, label: "Third party" },
];

export default function ServiceRecordAssignEngineerFields({
  assignTarget = SERVICE_ASSIGN_TARGET_NONE,
  onAssignTargetChange,
  assignEngineer = "NOT ASSIGNED",
  onAssignEngineerChange,
  thirdPartyId = "",
  onThirdPartyIdChange,
  internalEngineers = [],
  thirdPartyEngineers = [],
  assignTargetLabel = "Assign engineer",
  internalEngineerLabel = "Service engineer",
  thirdPartyEngineerLabel = "Third party engineer",
  selectClassName = "w-full rounded-md border border-gray-300 px-3 py-2 text-sm",
  labelClassName = "mb-1 mt-4 block text-sm font-medium text-gray-700",
  fieldClassName = "",
  loadingInternal = false,
  onAddThirdPartyClick,
  required = false,
}) {
  const wrapClass = fieldClassName ? fieldClassName : undefined;
  const requiredMark = required ? (
    <span className="text-red-600" aria-hidden>
      {" "}
      *
    </span>
  ) : null;

  return (
    <div className="space-y-4">
      <div className={wrapClass}>
        <label className={labelClassName}>
          {assignTargetLabel}
          {requiredMark}
        </label>
        <select
          className={selectClassName}
          value={assignTarget}
          onChange={(e) => onAssignTargetChange?.(e.target.value)}
          required={required}
          aria-required={required || undefined}
        >
          {ASSIGN_TARGET_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      {assignTarget === SERVICE_ASSIGN_TARGET_INTERNAL ? (
        <div className={wrapClass}>
          <label className={labelClassName}>
            {internalEngineerLabel}
            {requiredMark}
          </label>
          <select
            className={selectClassName}
            value={assignEngineer || "NOT ASSIGNED"}
            onChange={(e) => onAssignEngineerChange?.(e.target.value)}
            required={required}
            aria-required={required || undefined}
          >
            <option value="NOT ASSIGNED">NOT ASSIGNED</option>
            {internalEngineers.length > 0 ? (
              internalEngineers.map((eng) => (
                <option key={eng} value={eng}>
                  {eng}
                </option>
              ))
            ) : (
              <option disabled>{loadingInternal ? "Loading…" : "No engineers"}</option>
            )}
          </select>
        </div>
      ) : null}
      {assignTarget === SERVICE_ASSIGN_TARGET_THIRD_PARTY ? (
        <div className={wrapClass}>
          <label className={labelClassName}>
            {thirdPartyEngineerLabel}
            {requiredMark}
          </label>
          <div className="flex items-center gap-2">
            <select
              className={`${selectClassName} min-w-0 flex-1`}
              value={thirdPartyId || ""}
              onChange={(e) => onThirdPartyIdChange?.(e.target.value)}
              required={required}
              aria-required={required || undefined}
            >
              <option value="">— Select engineer —</option>
              {thirdPartyEngineers.length > 0 ? (
                thirdPartyEngineers.map((eng) => (
                  <option key={eng.engineer_id} value={String(eng.engineer_id)}>
                    {eng.name}
                    {eng.state ? ` (${eng.state})` : ""}
                  </option>
                ))
              ) : (
                <option disabled>No third-party engineers</option>
              )}
            </select>
            {onAddThirdPartyClick ? (
              <button
                type="button"
                title="Add third party engineer"
                onClick={onAddThirdPartyClick}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-indigo-300 bg-indigo-50 text-indigo-700 shadow-sm transition hover:bg-indigo-100"
              >
                <Plus className="h-5 w-5" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}