"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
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
        className="relative flex max-h-[min(90vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        role="dialog"
        aria-labelledby="assign-service-title"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h3
              id="assign-service-title"
              className="text-lg font-semibold text-slate-900"
            >
              Assign Service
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
          <AssignSiteContext record={record} />
          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <ServiceRecordAssignEngineerFields
              assignTarget={assignTarget}
              onAssignTargetChange={handleAssignTargetChange}
              assignEngineer={assignEngineer}
              onAssignEngineerChange={setAssignEngineer}
              thirdPartyId={assignThirdPartyId}
              onThirdPartyIdChange={setAssignThirdPartyId}
              internalEngineers={engineers}
              thirdPartyEngineers={thirdPartyEngineers}
              assignTargetLabel="Engineer type"
              internalEngineerLabel="Select engineer"
              thirdPartyEngineerLabel="Third party engineer"
              selectClassName="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              labelClassName="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
              fieldClassName="space-y-1"
              loadingInternal
              onAddThirdPartyClick={() => setAddThirdPartyOpen(true)}
            />
            {error ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            ) : null}
          </div>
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
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? "Assigning…" : "Assign"}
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