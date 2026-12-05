"use client";

import { useEffect, useState } from "react";
import ServiceRecordAssignEngineerFields from "@/components/services/ServiceRecordAssignEngineerFields";
import AddThirdPartyEngineerModal from "@/components/thirdParty/AddThirdPartyEngineerModal";
import {
  SERVICE_ASSIGN_TARGET_INTERNAL,
  SERVICE_ASSIGN_TARGET_NONE,
  SERVICE_ASSIGN_TARGET_THIRD_PARTY,
  assignServiceRecordEngineer,
  fetchActiveEngineerOptions,
  resolveServiceAssignFields,
  serviceAssignTargetFromRecord,
  thirdPartyIdFromRecord,
  wantsServiceAssign,
} from "@/lib/serviceRecordStatusPermissions";

export default function ServiceRecordAssignEngineerModal({
  open,
  record,
  onClose,
  onAssigned,
}) {
  const serviceId = record?.service_id;
  const [assignTarget, setAssignTarget] = useState(SERVICE_ASSIGN_TARGET_NONE);
  const [assignEngineer, setAssignEngineer] = useState("NOT ASSIGNED");
  const [assignThirdPartyId, setAssignThirdPartyId] = useState("");
  const [engineers, setEngineers] = useState([]);
  const [thirdPartyEngineers, setThirdPartyEngineers] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [addThirdPartyOpen, setAddThirdPartyOpen] = useState(false);

  useEffect(() => {
    if (!open || !record) return;
    setAssignTarget(serviceAssignTargetFromRecord(record));
    setAssignEngineer(record.assigned_to || "NOT ASSIGNED");
    setAssignThirdPartyId(thirdPartyIdFromRecord(record));
    setError("");
    let cancelled = false;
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
  }, [open, record]);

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
  };

  if (!open || !record) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div
        className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
        role="dialog"
        aria-labelledby="assign-service-title"
      >
        <button
          type="button"
          onClick={close}
          className="absolute right-3 top-3 text-slate-400 hover:text-slate-700"
          aria-label="Close"
        >
          ✕
        </button>
        <h3 id="assign-service-title" className="mb-4 text-lg font-semibold text-slate-800">
          Assign Service (ID: {serviceId})
        </h3>
        <AssignSiteContext record={record} />
        <div className="space-y-4">
          <ServiceRecordAssignEngineerFields
            assignTarget={assignTarget}
            onAssignTargetChange={handleAssignTargetChange}
            assignEngineer={assignEngineer}
            onAssignEngineerChange={setAssignEngineer}
            thirdPartyId={assignThirdPartyId}
            onThirdPartyIdChange={setAssignThirdPartyId}
            internalEngineers={engineers}
            thirdPartyEngineers={thirdPartyEngineers}
            selectClassName="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            labelClassName="mb-1 block text-sm font-medium text-slate-700"
            loadingInternal
            onAddThirdPartyClick={() => setAddThirdPartyOpen(true)}
          />
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={close}
              disabled={submitting}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? "Assigning…" : "Assign"}
            </button>
          </div>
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

function AssignSiteContext({ record }) {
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

  const itemClass =
    "rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm";
  const labelClass = "block text-[11px] font-semibold uppercase tracking-wide text-slate-500";
  const valueClass = "mt-0.5 break-words text-slate-800";

  return (
    <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
      {deliveryAddress ? (
        <div className={itemClass}>
          <span className={labelClass}>Delivered Address</span>
          <span className={`${valueClass} whitespace-pre-wrap`}>{deliveryAddress}</span>
        </div>
      ) : null}
      {sitePersonName ? (
        <div className={itemClass}>
          <span className={labelClass}>Site Person Name</span>
          <span className={valueClass}>{sitePersonName}</span>
        </div>
      ) : null}
      {sitePersonContact ? (
        <div className={itemClass}>
          <span className={labelClass}>Site Person Contact</span>
          <span className={`${valueClass} tabular-nums`}>{sitePersonContact}</span>
        </div>
      ) : null}
    </div>
  );
}