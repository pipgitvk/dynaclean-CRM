"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import ServiceRecordAssignEngineerFields from "@/components/services/ServiceRecordAssignEngineerFields";
import AddThirdPartyEngineerModal from "@/components/thirdParty/AddThirdPartyEngineerModal";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { isServiceRecordAssigned } from "@/lib/serviceRecordAssignment";
import {
  SERVICE_ASSIGN_TARGET_INTERNAL,
  SERVICE_ASSIGN_TARGET_NONE,
  SERVICE_ASSIGN_TARGET_THIRD_PARTY,
  applyServiceStatusUpdate,
  assignServiceRecordEngineer,
  fetchActiveEngineerOptions,
  installationSiteComplete,
  installationSiteConfirmComplete,
  installationSiteFromRecord,
  openInstallationDeliveredAssignSiteComplete,
  plannedDateForInput,
  resolveServiceAssignFields,
  serviceAssignTargetFromRecord,
  thirdPartyIdFromRecord,
  wantsServiceAssign,
  ASSIGN_FORM_ASSIGNED_TO_ONLY,
  ASSIGN_FORM_OPEN_INSTALLATION_DELIVERED,
} from "@/lib/serviceRecordStatusPermissions";
import {
  INSTALLATION_MODE_OPTIONS,
  installationModeLabel,
  normalizeInstallationMode,
} from "@/lib/installationMode";

const PLANNED_NOTES_PLACEHOLDER = "followup planning";

export { ASSIGN_FORM_ASSIGNED_TO_ONLY, ASSIGN_FORM_OPEN_INSTALLATION_DELIVERED };

function firstFilled(...values) {
  for (const value of values) {
    const s = String(value ?? "").trim();
    if (s) return s;
  }
  return "";
}

async function fetchInstallationSiteSeed(serviceId, record) {
  const base = {
    ...installationSiteFromRecord(record),
    delivery_address: firstFilled(record?.delivery_address),
    relocate_address: firstFilled(record?.relocate_address),
  };
  if (!serviceId) return base;
  try {
    const res = await fetch(`/api/service-records/${serviceId}`, { cache: "no-store" });
    if (!res.ok) return base;
    const data = await res.json();
    const p = data.product || {};
    const snap = p.assign_snapshot || {};
    const rec = data.record || {};
    const followup = firstFilled(
      rec.assign_followup_mode,
      snap.assign_followup_mode,
    );
    const submittedAssign = followup === "call" || followup === "message";
    return {
      ...installationSiteFromRecord({
        service_type: rec.service_type || record?.service_type,
        installed_address: firstFilled(p.relocate_address, p.installed_address),
        installed_address_from_wp: p.installed_address,
        site_person: submittedAssign ? firstFilled(snap.site_person) : "",
        site_email: submittedAssign ? firstFilled(snap.site_email) : "",
        site_contact: submittedAssign ? firstFilled(snap.site_contact) : "",
        site_person_designation: submittedAssign
          ? firstFilled(snap.site_person_designation)
          : "",
        assign_followup_mode: followup,
      }),
      delivery_address: firstFilled(record?.delivery_address, p.installed_address),
      relocate_address: submittedAssign
        ? firstFilled(p.relocate_address, snap.relocate_address)
        : firstFilled(p.relocate_address),
      assigned_to: firstFilled(rec.assigned_to, record?.assigned_to, record?.service_engineer),
      assigned_to_type: rec.assigned_to_type || record?.assigned_to_type || "",
      assigned_to_id: rec.assigned_to_id ?? record?.assigned_to_id ?? null,
      third_party_engineer_id:
        rec.third_party_engineer_id ?? record?.third_party_engineer_id ?? null,
      installation_mode: normalizeInstallationMode(
        rec.installation_mode ?? record?.installation_mode,
      ),
    };
  } catch {
    return base;
  }
}

function isInstallationAssignRecord(record) {
  return (
    String(record?.service_type || "").trim().toUpperCase() === "INSTALLATION"
  );
}

function isComplaintAssignRecord(record) {
  const type = String(record?.service_type || "").trim().toUpperCase();
  return type === "COMPLAINT" || type === "PREVENTIVE MAINTENANCE";
}

export default function ServiceRecordAssignEngineerModal({
  open,
  record,
  onClose,
  onAssigned,
  assignFormVariant = "default",
}) {
  const serviceId = record?.service_id;
  const assignedToOnly = assignFormVariant === ASSIGN_FORM_ASSIGNED_TO_ONLY;
  const isInstallation = isInstallationAssignRecord(record);
  const serialNumber = String(record?.serial_number || "").trim();
  const openInstallationDeliveredForm =
    !assignedToOnly &&
    assignFormVariant === ASSIGN_FORM_OPEN_INSTALLATION_DELIVERED &&
    (isInstallation || (isComplaintAssignRecord(record) && serialNumber));
  const showSiteDetailsSection =
    !assignedToOnly && (isInstallation || openInstallationDeliveredForm);
  const serviceTypeLabel = String(record?.service_type || "INSTALLATION").trim();
  const [assignTarget, setAssignTarget] = useState(SERVICE_ASSIGN_TARGET_NONE);
  const [assignEngineer, setAssignEngineer] = useState("NOT ASSIGNED");
  const [assignThirdPartyId, setAssignThirdPartyId] = useState("");
  const emptySiteForm = () => ({
    installation_address: "",
    site_person: "",
    site_email: "",
    site_contact: "",
    site_person_designation: "",
    followup_by: "",
  });
  const [siteForm, setSiteForm] = useState(emptySiteForm);
  const [siteConfirm, setSiteConfirm] = useState({
    site_person: "",
    site_contact: "",
  });
  const [engineers, setEngineers] = useState([]);
  const [thirdPartyEngineers, setThirdPartyEngineers] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [siteLoading, setSiteLoading] = useState(false);
  const [addThirdPartyOpen, setAddThirdPartyOpen] = useState(false);
  const [plannedDate, setPlannedDate] = useState("");
  const [plannedNotes, setPlannedNotes] = useState("");
  const [deliveryAddressMode, setDeliveryAddressMode] = useState("same");
  const [registeredDeliveryAddress, setRegisteredDeliveryAddress] = useState("");
  const [updatedDeliveryAddress, setUpdatedDeliveryAddress] = useState("");
  const [siteLocked, setSiteLocked] = useState(false);
  const [currentAssignedLabel, setCurrentAssignedLabel] = useState("");
  const [installationMode, setInstallationMode] = useState("");

  const resolveOpenDeliveredInstallationSite = () => {
    const installation_address =
      deliveryAddressMode === "different"
        ? String(updatedDeliveryAddress || "").trim()
        : String(registeredDeliveryAddress || "").trim();
    return {
      ...siteForm,
      installation_address,
    };
  };

  const handleDeliveryAddressModeChange = (mode) => {
    const next = mode === "different" ? "different" : "same";
    setDeliveryAddressMode(next);
    if (next === "same") {
      setUpdatedDeliveryAddress("");
    }
  };

  useEffect(() => {
    if (!open || !record) return;
    setAssignTarget(serviceAssignTargetFromRecord(record));
    setAssignEngineer(record.assigned_to || "NOT ASSIGNED");
    setAssignThirdPartyId(thirdPartyIdFromRecord(record));
    setCurrentAssignedLabel(
      isServiceRecordAssigned(record.assigned_to)
        ? String(record.assigned_to).trim()
        : "",
    );
    setError("");
    setPlannedDate(plannedDateForInput(record.planned_date) || "");
    setPlannedNotes(String(record.status_description || "").trim());
    setSiteConfirm({ site_person: "", site_contact: "" });
    setDeliveryAddressMode("same");
    setUpdatedDeliveryAddress("");
    setSiteLocked(false);
    setInstallationMode(
      normalizeInstallationMode(record?.installation_mode),
    );
    let cancelled = false;

    (async () => {
      if (showSiteDetailsSection) {
        setSiteLoading(true);
        const seed = await fetchInstallationSiteSeed(serviceId, record);
        if (!cancelled) {
          if (openInstallationDeliveredForm) {
            const registered = firstFilled(
              seed.delivery_address,
              seed.installation_address,
            );
            setRegisteredDeliveryAddress(registered);
            const deliveredSiteForLock = {
              installation_address: firstFilled(
                seed.relocate_address,
                seed.delivery_address,
                seed.installation_address,
              ),
              site_person: seed.site_person,
              site_contact: seed.site_contact,
              site_person_designation: seed.site_person_designation,
              followup_by: firstFilled(seed.assign_followup_mode, seed.followup_by),
            };
            const alreadySaved =
              openInstallationDeliveredAssignSiteComplete(deliveredSiteForLock);
            setSiteLocked(alreadySaved);
            const assignedRecord = {
              ...record,
              assigned_to: firstFilled(
                seed.assigned_to,
                record.assigned_to,
                record.service_engineer,
              ),
              assigned_to_type: seed.assigned_to_type || record.assigned_to_type,
              assigned_to_id: seed.assigned_to_id ?? record.assigned_to_id,
              third_party_engineer_id:
                seed.third_party_engineer_id ?? record.third_party_engineer_id,
            };
            setAssignTarget(serviceAssignTargetFromRecord(assignedRecord));
            setAssignEngineer(assignedRecord.assigned_to || "NOT ASSIGNED");
            setAssignThirdPartyId(thirdPartyIdFromRecord(assignedRecord));
            setInstallationMode(
              normalizeInstallationMode(
                seed.installation_mode ?? record?.installation_mode,
              ),
            );
            if (alreadySaved) {
              const relocate = firstFilled(seed.relocate_address);
              const sameAddress =
                !relocate ||
                relocate.replace(/\s+/g, " ").toLowerCase() ===
                  registered.replace(/\s+/g, " ").toLowerCase();
              setDeliveryAddressMode(sameAddress ? "same" : "different");
              setUpdatedDeliveryAddress(sameAddress ? "" : relocate);
              setSiteForm({
                installation_address: firstFilled(
                  seed.installation_address,
                  relocate,
                  registered,
                ),
                site_person: seed.site_person || "",
                site_email: seed.site_email || "",
                site_contact: seed.site_contact || "",
                site_person_designation: seed.site_person_designation || "",
                followup_by: String(seed.followup_by || "").trim().toLowerCase(),
              });
            } else {
              setSiteForm(emptySiteForm());
            }
          } else {
            setSiteLocked(false);
            setRegisteredDeliveryAddress("");
            setSiteForm(seed);
          }
          setSiteConfirm({ site_person: "", site_contact: "" });
          setSiteLoading(false);
        }
      } else if (assignedToOnly && serviceId) {
        const seed = await fetchInstallationSiteSeed(serviceId, record);
        if (!cancelled) {
          const assignedRecord = {
            ...record,
            assigned_to: firstFilled(
              seed.assigned_to,
              record.assigned_to,
              record.service_engineer,
            ),
            assigned_to_type: seed.assigned_to_type || record.assigned_to_type,
            assigned_to_id: seed.assigned_to_id ?? record.assigned_to_id,
            third_party_engineer_id:
              seed.third_party_engineer_id ?? record.third_party_engineer_id,
          };
          setAssignTarget(serviceAssignTargetFromRecord(assignedRecord));
          setAssignEngineer(assignedRecord.assigned_to || "NOT ASSIGNED");
          setAssignThirdPartyId(thirdPartyIdFromRecord(assignedRecord));
          setCurrentAssignedLabel(
            isServiceRecordAssigned(assignedRecord.assigned_to)
              ? String(assignedRecord.assigned_to).trim()
              : "",
          );
        }
      } else {
        setRegisteredDeliveryAddress("");
        setSiteForm(emptySiteForm());
        setSiteConfirm({ site_person: "", site_contact: "" });
        setSiteLocked(false);
      }
    })();

    (async () => {
      try {
        const { internalNames, thirdPartyEngineers: tp } =
          await fetchActiveEngineerOptions(record);
        if (!cancelled) {
          setEngineers(internalNames);
          setThirdPartyEngineers(tp);
        }
      } catch {
        if (!cancelled) {
          setEngineers([]);
          setThirdPartyEngineers([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, record, serviceId, openInstallationDeliveredForm, showSiteDetailsSection, assignedToOnly]);

  const close = () => {
    if (submitting) return;
    onClose?.();
  };

  const reloadThirdPartyEngineers = async () => {
    if (!record) return [];
    try {
      const { thirdPartyEngineers: tp } = await fetchActiveEngineerOptions(record);
      setThirdPartyEngineers(tp);
      return tp;
    } catch {
      setThirdPartyEngineers([]);
      return [];
    }
  };

  const handleAssignTargetChange = (v) => {
    setAssignTarget(v);
    if (v === SERVICE_ASSIGN_TARGET_INTERNAL) {
      setAssignThirdPartyId("");
    } else if (v === SERVICE_ASSIGN_TARGET_THIRD_PARTY) {
      setAssignEngineer("NOT ASSIGNED");
    } else {
      setAssignEngineer("NOT ASSIGNED");
      setAssignThirdPartyId("");
    }
  };

  const engineerSelectOptions = (() => {
    const list = Array.isArray(engineers) ? [...engineers] : [];
    const current = String(assignEngineer || "").trim();
    if (
      current &&
      current.toUpperCase() !== "NOT ASSIGNED" &&
      !list.some((name) => String(name).trim() === current)
    ) {
      list.unshift(current);
    }
    return list;
  })();
  const assignEngineerFields = (
    <ServiceRecordAssignEngineerFields
      assignTarget={assignTarget}
      onAssignTargetChange={handleAssignTargetChange}
      assignEngineer={assignEngineer}
      onAssignEngineerChange={setAssignEngineer}
      thirdPartyId={assignThirdPartyId}
      onThirdPartyIdChange={setAssignThirdPartyId}
      internalEngineers={engineerSelectOptions}
      thirdPartyEngineers={thirdPartyEngineers}
      assignTargetLabel={
        openInstallationDeliveredForm ? "Assigned engineer" : "Engineer type"
      }
      internalEngineerLabel="Assigned engineer"
      thirdPartyEngineerLabel="Third party engineer"
      selectClassName="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
      labelClassName="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
      fieldClassName="space-y-1"
      loadingInternal
      required
      onAddThirdPartyClick={() => setAddThirdPartyOpen(true)}
    />
  );

  const handleThirdPartyCreated = async ({ engineer_id, name, state }) => {
    setAddThirdPartyOpen(false);
    setAssignTarget(SERVICE_ASSIGN_TARGET_THIRD_PARTY);
    const tp = await reloadThirdPartyEngineers();
    const idStr = String(engineer_id);
    const inList = tp.some((e) => String(e.engineer_id) === idStr);
    if (!inList && engineer_id) {
      setThirdPartyEngineers((prev) => [
        ...prev,
        { engineer_id, name: name || `Engineer #${engineer_id}`, state: state || "" },
      ]);
    }
    setAssignThirdPartyId(idStr);
  };

  const handleSubmit = async () => {
    if (!serviceId) {
      setError("Missing service record.");
      return;
    }
    if (
      !wantsServiceAssign(assignTarget, assignEngineer, assignThirdPartyId)
    ) {
      setError("Please select an engineer.");
      return;
    }
    if (assignedToOnly) {
      const { assigned_to, third_party_engineer_id } = resolveServiceAssignFields(
        assignTarget,
        assignEngineer,
        assignThirdPartyId,
        thirdPartyEngineers,
      );
      setSubmitting(true);
      setError("");
      try {
        const data = await assignServiceRecordEngineer(
          serviceId,
          assigned_to,
          third_party_engineer_id,
          null,
        );
        const tpIdNum = third_party_engineer_id ? Number(third_party_engineer_id) : null;
        onAssigned?.({
          assigned_to,
          third_party_engineer_id: tpIdNum,
          assigned_to_id: tpIdNum,
          assigned_to_type: tpIdNum ? "third_party" : "internal",
          engineer_assigned_by: data?.engineer_assigned_by,
        });
        onClose?.();
      } catch (e) {
        setError(e.message || "Something went wrong.");
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const plannedDateValue = String(plannedDate || "").trim();
    if (!plannedDateValue) {
      setError("Please select a planned date.");
      return;
    }
    if (
      openInstallationDeliveredForm &&
      !normalizeInstallationMode(installationMode)
    ) {
      setError("Please select installation mode.");
      return;
    }
    const installationModeValue = normalizeInstallationMode(installationMode);
    const plannedNotesValue = String(plannedNotes || "").trim();
    if (openInstallationDeliveredForm) {
      if (
        !siteLocked &&
        !openInstallationDeliveredAssignSiteComplete(resolveOpenDeliveredInstallationSite())
      ) {
        setError(
          deliveryAddressMode === "different"
            ? "Updated delivery address, site person, contact, designation, and follow-up mode are required."
            : "Delivery address, site person, contact, designation, and follow-up mode are required.",
        );
        return;
      }
    } else if (isInstallation) {
      if (!installationSiteConfirmComplete(siteConfirm)) {
        setError("Confirm site person name and contact number are required.");
        return;
      }
      const installationSitePayload = {
        ...siteForm,
        site_person: siteConfirm.site_person,
        site_contact: siteConfirm.site_contact,
      };
      if (!installationSiteComplete(installationSitePayload)) {
        setError("Please fill the installation address.");
        return;
      }
    }
    const { assigned_to, third_party_engineer_id } = resolveServiceAssignFields(
      assignTarget,
      assignEngineer,
      assignThirdPartyId,
      thirdPartyEngineers,
    );
    setSubmitting(true);
    setError("");
    try {
      const installationSite = openInstallationDeliveredForm
        ? siteLocked
          ? null
          : {
              ...resolveOpenDeliveredInstallationSite(),
              open_installation_assign: true,
            }
        : isInstallation
          ? {
              ...siteForm,
              site_person: siteConfirm.site_person,
              site_contact: siteConfirm.site_contact,
            }
          : null;
      const data = await assignServiceRecordEngineer(
        serviceId,
        assigned_to,
        third_party_engineer_id,
        installationSite,
        openInstallationDeliveredForm
          ? { installation_mode: installationModeValue }
          : null,
      );
      await applyServiceStatusUpdate({
        service_id: serviceId,
        status: "PLANNED",
        description: plannedNotesValue,
        planned_date: plannedDateValue,
      });
      const tpIdNum = third_party_engineer_id ? Number(third_party_engineer_id) : null;
      const patch = {
        assigned_to,
        third_party_engineer_id: tpIdNum,
        assigned_to_id: tpIdNum,
        assigned_to_type: tpIdNum ? "third_party" : "internal",
        engineer_assigned_by: data?.engineer_assigned_by,
        status: "PLANNED",
        planned_date: plannedDateValue,
        status_description: plannedNotesValue,
        installation_mode: installationModeValue,
      };
      if (openInstallationDeliveredForm && data?.relocation?.applied) {
        if (data.relocation.relocate_address != null) {
          patch.relocate_address = data.relocation.relocate_address;
        }
        const entry = data.relocation.history_entry;
        if (entry) {
          const prev = Array.isArray(record?.relocation_history)
            ? record.relocation_history
            : [];
          patch.relocation_history = [...prev, entry];
        }
      }
      onAssigned?.(patch);
      onClose?.();
    } catch (e) {
      setError(e.message || "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open || !record) return null;

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20";
  const readOnlyInputClass =
    "w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700 shadow-sm cursor-not-allowed";
  const labelClass =
    "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500";
  const requiredMark = (
    <span className="text-red-600" aria-hidden>
      {" "}
      *
    </span>
  );
  const plannedVisitFields = (
    <div className="space-y-3">
      <div>
        <label className={labelClass}>
          Planned date
          {requiredMark}
        </label>
        <TypeableDateFilterInput
          value={plannedDate}
          onChange={setPlannedDate}
          className={inputClass}
          wrapperClassName="relative flex w-full items-stretch"
          disabled={submitting}
        />
      </div>
      <div>
        <label className={labelClass}>Notes</label>
        <textarea
          rows={3}
          className={inputClass}
          placeholder={PLANNED_NOTES_PLACEHOLDER}
          value={plannedNotes}
          onChange={(e) => setPlannedNotes(e.target.value)}
          disabled={submitting}
        />
      </div>
    </div>
  );
  const confirmReady = installationSiteConfirmComplete(siteConfirm);
  const addressReady = Boolean(String(siteForm.installation_address || "").trim());
  const openDeliveredReady = openInstallationDeliveredAssignSiteComplete(
    openInstallationDeliveredForm ? resolveOpenDeliveredInstallationSite() : siteForm,
  );
  const engineerReady = wantsServiceAssign(
    assignTarget,
    assignEngineer,
    assignThirdPartyId,
  );
  const installationModeReady =
    !openInstallationDeliveredForm ||
    Boolean(normalizeInstallationMode(installationMode));
  const installationAssignReady = assignedToOnly
    ? engineerReady
    : engineerReady &&
      Boolean(String(plannedDate || "").trim()) &&
      installationModeReady &&
      (!showSiteDetailsSection ||
        (!siteLoading &&
          (openInstallationDeliveredForm
            ? siteLocked || openDeliveredReady
            : confirmReady && addressReady)));

  const installationModeSelect = (
    <div>
      <label className={labelClass}>
        Installation mode
        {requiredMark}
      </label>
      <select
        required
        className={inputClass}
        value={installationMode}
        onChange={(e) => setInstallationMode(e.target.value)}
        disabled={submitting || siteLoading}
      >
        <option value="">Select…</option>
        {INSTALLATION_MODE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div
        className={`relative flex max-h-[min(92vh,780px)] w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl ${
          assignedToOnly ? "max-w-lg" : "max-w-2xl sm:max-w-3xl"
        }`}
        role="dialog"
        aria-labelledby="assign-service-title"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h3
              id="assign-service-title"
              className="text-lg font-semibold text-slate-900"
            >
              {assignedToOnly ? "Edit assigned to" : "Assign Service"}
            </h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Service ID{" "}
              <span className="font-medium tabular-nums text-slate-700">
                {serviceId}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {assignedToOnly ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Currently assigned
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {currentAssignedLabel || "Not assigned"}
                </p>
              </div>
              {assignEngineerFields}
              {error ? (
                <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              ) : null}
            </div>
          ) : showSiteDetailsSection ? (
            <section
              className="mb-4 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5"
              aria-label="Site details"
            >
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Site details
              </p>
              {siteLoading ? (
                <p className="text-sm text-slate-500">Loading site details…</p>
              ) : openInstallationDeliveredForm ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Serial no</label>
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        className={readOnlyInputClass}
                        value={serialNumber || "—"}
                        aria-readonly="true"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Service</label>
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        className={readOnlyInputClass}
                        value={
                          serviceId
                            ? `${serviceTypeLabel} · ${serviceId}`
                            : serviceTypeLabel
                        }
                        aria-readonly="true"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Delivery address
                      </span>
                      <label
                        className={`inline-flex items-center gap-2 text-sm font-medium text-slate-700 ${
                          siteLocked ? "cursor-not-allowed opacity-80" : "cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          checked={deliveryAddressMode === "different"}
                          disabled={siteLocked}
                          onChange={(e) =>
                            handleDeliveryAddressModeChange(
                              e.target.checked ? "different" : "same",
                            )
                          }
                        />
                        Different
                      </label>
                    </div>
                    <textarea
                      readOnly
                      tabIndex={-1}
                      rows={2}
                      className={readOnlyInputClass}
                      value={registeredDeliveryAddress}
                      aria-readonly="true"
                    />
                  </div>
                  {siteLocked ? (
                    <>
                      <p className="rounded-md border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                        Site details already saved — only assigned engineer can be changed.
                      </p>
                      {deliveryAddressMode === "different" ? (
                        <div>
                          <label className={labelClass}>Updated delivery address</label>
                          <textarea
                            readOnly
                            tabIndex={-1}
                            rows={2}
                            className={readOnlyInputClass}
                            value={updatedDeliveryAddress}
                            aria-readonly="true"
                          />
                        </div>
                      ) : null}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className={labelClass}>Site person name</label>
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            className={readOnlyInputClass}
                            value={siteForm.site_person}
                            aria-readonly="true"
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Site person contact</label>
                          <input
                            type="tel"
                            readOnly
                            tabIndex={-1}
                            className={readOnlyInputClass}
                            value={siteForm.site_contact}
                            aria-readonly="true"
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelClass}>Designation</label>
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          className={readOnlyInputClass}
                          value={siteForm.site_person_designation}
                          aria-readonly="true"
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Site person email</label>
                        <input
                          type="email"
                          readOnly
                          tabIndex={-1}
                          className={readOnlyInputClass}
                          value={siteForm.site_email || "—"}
                          aria-readonly="true"
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Follow-up by</label>
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          className={readOnlyInputClass}
                          value={
                            siteForm.followup_by === "message"
                              ? "Message"
                              : siteForm.followup_by === "call"
                                ? "Call"
                                : siteForm.followup_by || "—"
                          }
                          aria-readonly="true"
                        />
                      </div>
                      {normalizeInstallationMode(installationMode) ? (
                        <div>
                          <label className={labelClass}>Installation mode</label>
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            className={readOnlyInputClass}
                            value={installationModeLabel(installationMode)}
                            aria-readonly="true"
                          />
                        </div>
                      ) : (
                        installationModeSelect
                      )}
                      <div className="space-y-3 rounded-lg border border-indigo-200 bg-white p-3">
                        {assignEngineerFields}
                        {plannedVisitFields}
                      </div>
                    </>
                  ) : (
                    <>
                  {deliveryAddressMode === "different" ? (
                    <div>
                      <label className={labelClass}>
                        Updated delivery address
                        {requiredMark}
                      </label>
                      <textarea
                        required
                        rows={2}
                        className={inputClass}
                        value={updatedDeliveryAddress}
                        onChange={(e) => setUpdatedDeliveryAddress(e.target.value)}
                        placeholder="Enter the new delivery / installation address"
                      />
                    </div>
                  ) : null}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>
                        Site person name
                        {requiredMark}
                      </label>
                      <input
                        type="text"
                        required
                        className={inputClass}
                        value={siteForm.site_person}
                        onChange={(e) =>
                          setSiteForm((p) => ({
                            ...p,
                            site_person: e.target.value,
                          }))
                        }
                        autoComplete="off"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>
                        Site person contact
                        {requiredMark}
                      </label>
                      <input
                        type="tel"
                        required
                        className={inputClass}
                        value={siteForm.site_contact}
                        onChange={(e) =>
                          setSiteForm((p) => ({
                            ...p,
                            site_contact: e.target.value,
                          }))
                        }
                        autoComplete="off"
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>
                      Designation
                      {requiredMark}
                    </label>
                    <input
                      type="text"
                      required
                      className={inputClass}
                      value={siteForm.site_person_designation}
                      onChange={(e) =>
                        setSiteForm((p) => ({
                          ...p,
                          site_person_designation: e.target.value,
                        }))
                      }
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Site person email</label>
                    <input
                      type="email"
                      className={inputClass}
                      value={siteForm.site_email}
                      onChange={(e) =>
                        setSiteForm((p) => ({
                          ...p,
                          site_email: e.target.value,
                        }))
                      }
                      autoComplete="off"
                    />
                  </div>
                  <fieldset>
                    <legend className={`${labelClass} mb-2`}>
                      Follow-up by
                      {requiredMark}
                    </legend>
                    <div className="flex flex-wrap gap-4 text-sm text-slate-800">
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="radio"
                          name="assign-followup-by"
                          value="call"
                          checked={siteForm.followup_by === "call"}
                          onChange={() =>
                            setSiteForm((p) => ({ ...p, followup_by: "call" }))
                          }
                        />
                        Call
                      </label>
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="radio"
                          name="assign-followup-by"
                          value="message"
                          checked={siteForm.followup_by === "message"}
                          onChange={() =>
                            setSiteForm((p) => ({
                              ...p,
                              followup_by: "message",
                            }))
                          }
                        />
                        Message
                      </label>
                    </div>
                  </fieldset>
                  {installationModeSelect}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className={labelClass}>Delivered / installation address</label>
                    <input
                      type="text"
                      readOnly
                      tabIndex={-1}
                      className={readOnlyInputClass}
                      value={siteForm.installation_address}
                      aria-readonly="true"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Site person name</label>
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        className={readOnlyInputClass}
                        value={siteForm.site_person}
                        aria-readonly="true"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Site person contact</label>
                      <input
                        type="tel"
                        readOnly
                        tabIndex={-1}
                        className={readOnlyInputClass}
                        value={siteForm.site_contact}
                        aria-readonly="true"
                      />
                    </div>
                  </div>
                  <div className="border-t border-slate-200 pt-3" aria-hidden />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>
                        Confirm site person name
                        {requiredMark}
                      </label>
                      <input
                        type="text"
                        required
                        aria-required="true"
                        className={inputClass}
                        value={siteConfirm.site_person}
                        onChange={(e) =>
                          setSiteConfirm((p) => ({
                            ...p,
                            site_person: e.target.value,
                          }))
                        }
                        autoComplete="off"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>
                        Confirm contact number
                        {requiredMark}
                      </label>
                      <input
                        type="tel"
                        required
                        aria-required="true"
                        className={inputClass}
                        value={siteConfirm.site_contact}
                        onChange={(e) =>
                          setSiteConfirm((p) => ({
                            ...p,
                            site_contact: e.target.value,
                          }))
                        }
                        autoComplete="off"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] leading-snug text-slate-500">
                    Address and site person above are from warranty (read-only)
                    and are never replaced. Both confirm fields are mandatory. If
                    they differ,
                    a new relocation entry is saved (Total Registered history
                    icon shows registered plus confirmed contact). Same values
                    unchanged.
                  </p>
                </div>
              )}
            </section>
          ) : (
            <AssignSiteContextReadOnly record={record} />
          )}
          {assignedToOnly ? null : siteLocked && openInstallationDeliveredForm ? (
            error ? (
              <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            ) : null
          ) : (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
              {openInstallationDeliveredForm && !showSiteDetailsSection
                ? installationModeSelect
                : null}
              {assignEngineerFields}
              {plannedVisitFields}
              {error ? (
                <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-slate-50/80 px-5 py-3">
          <button
            type="button"
            onClick={close}
            disabled={submitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || !installationAssignReady}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? (assignedToOnly ? "Saving…" : "Assigning…") : assignedToOnly ? "Save" : "Assign"}
          </button>
        </div>
      </div>
      <AddThirdPartyEngineerModal
        open={addThirdPartyOpen}
        onClose={() => setAddThirdPartyOpen(false)}
        onCreated={handleThirdPartyCreated}
      />
    </div>
  );
}

function AssignSiteContextReadOnly({ record }) {
  const deliveryAddress = String(record?.delivery_address || "").trim();
  const sitePersonName = String(
    record?.site_person || record?.contact_person || "",
  ).trim();
  const sitePersonContact = String(
    record?.site_contact || record?.contact || "",
  ).trim();

  if (!deliveryAddress && !sitePersonName && !sitePersonContact) {
    return null;
  }

  const labelClass =
    "block text-[11px] font-semibold uppercase tracking-wide text-slate-500";
  const valueClass = "mt-1 text-sm leading-snug text-slate-800";

  return (
    <section
      className="mb-4 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5"
      aria-label="Site details"
    >
      <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
        Site details
      </p>
      <div className="space-y-2.5">
        {deliveryAddress ? (
          <div className="rounded-md border border-slate-200/80 bg-white px-3 py-2.5">
            <span className={labelClass}>Delivered address</span>
            <p
              className={`${valueClass} max-h-28 overflow-y-auto whitespace-pre-wrap break-words pr-1`}
              title={deliveryAddress}
            >
              {deliveryAddress}
            </p>
          </div>
        ) : null}
        {sitePersonName || sitePersonContact ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {sitePersonName ? (
              <div className="rounded-md border border-slate-200/80 bg-white px-3 py-2.5">
                <span className={labelClass}>Site person</span>
                <p className={valueClass}>{sitePersonName}</p>
              </div>
            ) : null}
            {sitePersonContact ? (
              <div className="rounded-md border border-slate-200/80 bg-white px-3 py-2.5">
                <span className={labelClass}>Contact</span>
                <p className={`${valueClass} tabular-nums`}>{sitePersonContact}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}