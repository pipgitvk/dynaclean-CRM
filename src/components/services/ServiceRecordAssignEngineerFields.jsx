"use client";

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
  selectClassName = "w-full rounded-md border border-gray-300 px-3 py-2 text-sm",
  labelClassName = "mb-1 mt-4 block text-sm font-medium text-gray-700",
  loadingInternal = false,
}) {
  return (
    <>
      <label className={labelClassName}>Assign engineer</label>
      <select
        className={selectClassName}
        value={assignTarget}
        onChange={(e) => onAssignTargetChange?.(e.target.value)}
      >
        {ASSIGN_TARGET_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {assignTarget === SERVICE_ASSIGN_TARGET_INTERNAL ? (
        <>
          <label className={labelClassName}>Service engineer</label>
          <select
            className={selectClassName}
            value={assignEngineer || "NOT ASSIGNED"}
            onChange={(e) => onAssignEngineerChange?.(e.target.value)}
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
        </>
      ) : null}
      {assignTarget === SERVICE_ASSIGN_TARGET_THIRD_PARTY ? (
        <>
          <label className={labelClassName}>Third party engineer</label>
          <select
            className={selectClassName}
            value={thirdPartyId || ""}
            onChange={(e) => onThirdPartyIdChange?.(e.target.value)}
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
        </>
      ) : null}
    </>
  );
}