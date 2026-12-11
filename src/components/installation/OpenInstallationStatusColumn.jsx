"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import OpenInstallationServicesModal from "@/components/installation/OpenInstallationServicesModal";
import { openInstallationViewMoreBtnClass } from "@/components/installation/openInstallationViewMoreBtnClass";
import ServiceRecordStatusInlineCell from "@/components/services/ServiceRecordStatusInlineCell";
import {
  OPEN_INSTALLATION_INLINE_STATUS_OPTIONS,
  installationSiteFromRecord,
} from "@/lib/serviceRecordStatusPermissions";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import {
  parseUpcomingInstallationServiceDetails,
  serializeUpcomingInstallationServiceDetails,
} from "@/components/installation/UpcomingInstallationServiceStatusColumn";
import { normalizeOpenInstallationBucket } from "@/lib/serviceBeforeInstallationFilters";
import { effectiveOpenInstallationServiceStatus } from "@/lib/openInstallationEffectiveServiceStatus";

const OPEN_INSTALLATION_STATUS_PREVIEW = 3;

export function patchOpenInstallationRowService(
  row,
  serviceId,
  patch,
) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  let matched = false;
  const nextItems = items.map((it) => {
    if (it.serviceId !== serviceId) return it;
    matched = true;
    return {
      ...it,
      status: patch.status ?? it.status,
      scheduledDate:
        patch.planned_date != null
          ? patch.planned_date || "—"
          : it.scheduledDate,
      assignedTo: patch.assigned_to ?? it.assignedTo,
      statusDescription: patch.status_description ?? it.statusDescription,
    };
  });

  if (!matched && String(row?.service_id || "").trim() === String(serviceId)) {
    return {
      ...row,
      ...patch,
    };
  }

  const next = {
    ...row,
    service_details: serializeUpcomingInstallationServiceDetails(nextItems),
  };
  if (patch.engineer_assigned_by) {
    next.assigned_by = patch.engineer_assigned_by;
  }
  return next;
}

function itemToServiceRecord(item, row) {
  const scheduled =
    item.scheduledDate && item.scheduledDate !== "—" ? item.scheduledDate : null;
  const completed =
    item.completedDate && item.completedDate !== "—"
      ? item.completedDate
      : row.installed_date || row.completed_date || null;
  const effectiveStatus = effectiveOpenInstallationServiceStatus(row, item);
  return {
    service_id: item.serviceId,
    status: effectiveStatus && effectiveStatus !== "—" ? effectiveStatus : "PENDING",
    planned_date: scheduled,
    completed_date: completed,
    status_description: item.statusDescription || "",
    assigned_to:
      item.assignedTo && item.assignedTo !== "—"
        ? item.assignedTo
        : row.service_engineer || "NOT ASSIGNED",
    third_party_engineer_id: row.third_party_engineer_id,
    assigned_to_id: row.assigned_to_id,
    assigned_to_type: row.assigned_to_type,
    ...installationSiteFromRecord(row),
  };
}

function openInstallationStatusItemsForBucket(row, bucket) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details).map((it) => ({
    ...it,
    status: effectiveOpenInstallationServiceStatus(row, it),
  }));
  const b = normalizeOpenInstallationBucket(bucket);
  if (b === "completed") {
    return items.filter(
      (it) => String(it.status || "").trim().toUpperCase() === "COMPLETED",
    );
  }
  if (b === "delivered_pending") {
    return items.filter(
      (it) => String(it.status || "").trim().toUpperCase() === "PENDING",
    );
  }
  if (b === "installation_planned") {
    return items.filter((it) => {
      const s = String(it.status || "").trim().toUpperCase();
      return s === "PLANNED" || s === "IN PROGRESS";
    });
  }
  return items;
}

export default function OpenInstallationStatusColumn({
  row,
  role,
  onRowPatched,
  onAssignEngineer,
  dashboardBase = "admin-dashboard",
  openInstallationBucket = "",
  screenshotStyle = false,
}) {
  const [allStatusesOpen, setAllStatusesOpen] = useState(false);
  const items = openInstallationStatusItemsForBucket(row, openInstallationBucket);
  const orderInstallationDone = Number(row?.order_installation_status) === 1;
  const bucketNorm = normalizeOpenInstallationBucket(openInstallationBucket);
  const completedBucket = bucketNorm === "completed";
  const pendingBucket = bucketNorm === "delivered_pending";
  const plannedBucket = bucketNorm === "installation_planned";

  const handlePatch = (serviceId, patch) => {
    onRowPatched?.(patchOpenInstallationRowService(row, serviceId, patch));
  };

  const requestAssign = (serviceId) => {
    onAssignEngineer?.({
      ...row,
      service_id: serviceId,
      service_type: "INSTALLATION",
    });
  };

  const renderStatusCells = (list) =>
    list.map((item) => (
      <ServiceRecordStatusInlineCell
        key={item.serviceId}
        record={itemToServiceRecord(item, row)}
        role={role}
        statusOptions={OPEN_INSTALLATION_INLINE_STATUS_OPTIONS}
        compactStatusPill
        screenshotStyle={screenshotStyle}
        onRecordUpdated={(patch) => handlePatch(item.serviceId, patch)}
        onRequestAssign={() => requestAssign(item.serviceId)}
      />
    ));

  if (items.length === 0) {
    const fallbackId = String(row?.service_id || "").trim();
    const installedLabel =
      row.installed_date || row.completed_date || row.installation_date || null;
    if (!fallbackId) {
      if (orderInstallationDone && !completedBucket) {
        return (
          <div className="flex flex-col gap-1">
            <span className="inline-flex w-fit rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
              Completed (order)
            </span>
            {installedLabel ? (
              <span className="text-[10px] font-medium text-emerald-700">
                Installed: {formatCrmDateOnly(installedLabel, String(installedLabel).slice(0, 10))}
              </span>
            ) : null}
          </div>
        );
      }
      return <span className="text-xs text-slate-400">—</span>;
    }
    const fallbackStatus = effectiveOpenInstallationServiceStatus(
      row,
      fallbackId,
      row.status || "PENDING",
    );
    if (completedBucket && fallbackStatus !== "COMPLETED") {
      return <span className="text-xs text-slate-400">—</span>;
    }
    if (pendingBucket && fallbackStatus !== "PENDING") {
      return <span className="text-xs text-slate-400">—</span>;
    }
    if (
      plannedBucket &&
      fallbackStatus !== "PLANNED" &&
      fallbackStatus !== "IN PROGRESS"
    ) {
      return <span className="text-xs text-slate-400">—</span>;
    }
    const rec = {
      service_id: fallbackId,
      status: fallbackStatus || row.status || "PENDING",
      planned_date: row.planned_date || null,
      completed_date: row.completed_date || installedLabel,
      status_description: row.status_description || "",
      assigned_to: row.service_engineer || row.assigned_to || "NOT ASSIGNED",
      third_party_engineer_id: row.third_party_engineer_id,
      assigned_to_id: row.assigned_to_id,
      assigned_to_type: row.assigned_to_type,
      ...installationSiteFromRecord(row),
    };
    return (
      <ServiceRecordStatusInlineCell
        record={rec}
        role={role}
        statusOptions={OPEN_INSTALLATION_INLINE_STATUS_OPTIONS}
        compactStatusPill
        screenshotStyle={screenshotStyle}
        onRecordUpdated={(patch) => handlePatch(fallbackId, patch)}
        onRequestAssign={() => requestAssign(fallbackId)}
      />
    );
  }

  const hasMore = items.length > OPEN_INSTALLATION_STATUS_PREVIEW;
  const visibleItems = hasMore
    ? items.slice(0, OPEN_INSTALLATION_STATUS_PREVIEW)
    : items;
  const hiddenCount = items.length - OPEN_INSTALLATION_STATUS_PREVIEW;

  return (
    <>
      <div className={screenshotStyle ? "space-y-2" : "space-y-3"}>
        {renderStatusCells(visibleItems)}
        {hasMore ? (
          <button
            type="button"
            onClick={() => setAllStatusesOpen(true)}
            className={openInstallationViewMoreBtnClass}
            title={`View all ${items.length} service statuses`}
          >
            <Eye className="h-3 w-3" aria-hidden />
            <span>+{hiddenCount} more</span>
          </button>
        ) : null}
      </div>

      <OpenInstallationServicesModal
        isOpen={allStatusesOpen}
        onClose={() => setAllStatusesOpen(false)}
        title={`Services (${items.length})`}
        row={row}
        dashboardBase={dashboardBase}
        role={role}
        onRowPatched={onRowPatched}
        onAssignEngineer={onAssignEngineer}
        showStatusEditor
        openInstallationBucket={openInstallationBucket}
      />
    </>
  );
}