import { parseOpenInstallationDispatchItems } from "@/lib/openInstallationDispatchItems";
import { effectiveOpenInstallationServiceStatus } from "@/lib/openInstallationEffectiveServiceStatus";
import {
  listUpcomingInstallationServiceIds,
  parseUpcomingInstallationServiceDetails,
  serializeUpcomingInstallationServiceDetails,
} from "@/components/installation/UpcomingInstallationServiceStatusColumn";

export function listOpenInstallationSerialNumbers(record) {
  const raw = String(record?.serial_number || "").trim();
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(/[,|;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}

/** Align service IDs, products, serials, and service_details by row index. */
export function buildOpenInstallationServiceLineItems(row) {
  const details = parseUpcomingInstallationServiceDetails(row?.service_details);
  const detailById = new Map(
    details.map((d) => [String(d.serviceId || "").trim(), d]).filter(([id]) => id),
  );

  const serviceIds = listUpcomingInstallationServiceIds(row);
  const ids =
    serviceIds.length > 0
      ? serviceIds
      : details.map((d) => String(d.serviceId || "").trim()).filter(Boolean);

  const products = parseOpenInstallationDispatchItems(row?.model, row?.name);
  const serials = listOpenInstallationSerialNumbers(row);
  const fallbackName = String(row?.product_name || row?.name || "").trim();

  const count = Math.max(ids.length, products.length, serials.length, details.length);
  if (count === 0) return [];

  const lines = [];
  for (let i = 0; i < count; i += 1) {
    const serviceId = ids[i] || details[i]?.serviceId || "";
    if (!serviceId) continue;

    const detail = detailById.get(serviceId) ||
      details[i] || {
        serviceId,
        status: row?.status || "PENDING",
        scheduledDate: "—",
        assignedTo: "—",
        statusDescription: "",
        completedDate: "",
      };

    const serial = String(detail.serial || serials[i] || "").trim();
    const product =
      products[i] ||
      (products.length === 1 ? products[0] : {}) ||
      {};
    const productName =
      product.name ||
      product.code ||
      products[0]?.name ||
      fallbackName ||
      "—";

    const rawStatus = detail.status && detail.status !== "—" ? detail.status : "PENDING";
    lines.push({
      serviceId,
      productCode: product.code || "",
      productName,
      serial,
      status: effectiveOpenInstallationServiceStatus(row, {
        serviceId,
        status: rawStatus,
      }),
      serviceDetail: { ...detail, serial },
      reportIds: listOpenInstallationReportIdsForService(row, serviceId),
    });
  }

  return lines;
}

function productBySerialMap(row) {
  const serials = listOpenInstallationSerialNumbers(row);
  const products = parseOpenInstallationDispatchItems(row?.model, row?.name);
  const map = new Map();
  serials.forEach((sn, i) => {
    if (products[i]) map.set(sn.toLowerCase(), products[i]);
  });
  return map;
}

function lineToDisplayRow(row, line, index) {
  const products = parseOpenInstallationDispatchItems(row?.model, row?.name);
  const bySerial = productBySerialMap(row);
  const matched = line.serial
    ? bySerial.get(String(line.serial).trim().toLowerCase())
    : null;
  const product = matched || {
    code: line.productCode || (products.length === 1 ? products[0]?.code : ""),
    name: line.productName || (products.length === 1 ? products[0]?.name : ""),
  };
  const assigned =
    line.serviceDetail?.assignedTo && line.serviceDetail.assignedTo !== "—"
      ? line.serviceDetail.assignedTo
      : "";
  return {
    ...row,
    serial_number: line.serial || "",
    service_id: line.serviceId || "",
    model: product.code || "",
    name: product.name || "",
    service_details: line.serviceDetail
      ? serializeUpcomingInstallationServiceDetails([line.serviceDetail])
      : "",
    service_engineer: assigned || row.service_engineer,
    _lineKey: `${row.order_id ?? row.id ?? row.quote_number}:${line.serviceId || line.serial || index}`,
    _expandedFromOrder: true,
  };
}

function filterLinesForOpenInstallationBucket(lines, bucket) {
  const b = String(bucket || "")
    .trim()
    .toLowerCase();
  if (!b) return lines;
  return (Array.isArray(lines) ? lines : []).filter((line) => {
    const s = String(line?.status || "").trim().toUpperCase();
    if (b === "installation_planned") return s === "PLANNED" || s === "IN PROGRESS";
    if (b === "delivered_pending") return s === "PENDING";
    if (b === "completed") return s === "COMPLETED";
    return true;
  });
}

function filterLinesForServiceId(lines, serviceId) {
  const id = String(serviceId || "").trim();
  if (!id) return lines;
  return (Array.isArray(lines) ? lines : []).filter(
    (line) => String(line?.serviceId || "").trim() === id,
  );
}

/**
 * One table row per serial / installation service instead of stacking an order's
 * machines into a single line.
 */
export function expandOpenInstallationOrderRow(
  row,
  openInstallationBucket = "",
  serviceId = "",
) {
  if (!row) return [];
  const serviceLines = buildOpenInstallationServiceLineItems(row);
  if (serviceLines.length > 0) {
    return filterLinesForServiceId(
      filterLinesForOpenInstallationBucket(serviceLines, openInstallationBucket),
      serviceId,
    ).map((line, i) => lineToDisplayRow(row, line, i));
  }

  const serials = listOpenInstallationSerialNumbers(row);
  const products = parseOpenInstallationDispatchItems(row?.model, row?.name);
  const count = Math.max(serials.length, products.length);
  if (count <= 1) {
    return [
      {
        ...row,
        serial_number: serials[0] || row.serial_number || "",
        model: products[0]?.code || row.model || "",
        name: products[0]?.name || row.name || "",
        _lineKey: `${row.order_id ?? row.id ?? row.quote_number}:0`,
      },
    ];
  }

  return Array.from({ length: count }, (_, i) =>
    lineToDisplayRow(
      row,
      {
        serviceId: "",
        productCode: products[i]?.code || "",
        productName: products[i]?.name || "",
        serial: serials[i] || "",
        status: "",
        serviceDetail: null,
      },
      i,
    ),
  );
}

export function mergeExpandedOpenInstallationPatch(orderRow, patchedLine) {
  if (!orderRow) return patchedLine;
  const items = parseUpcomingInstallationServiceDetails(patchedLine?.service_details);
  const serviceId = String(
    items[0]?.serviceId || String(patchedLine?.service_id || "").split(",")[0] || "",
  ).trim();
  if (!serviceId || !patchedLine?._expandedFromOrder) {
    return { ...orderRow, ...patchedLine };
  }
  const one = items[0] || {};
  return patchOpenInstallationOrderServiceDetails(orderRow, serviceId, {
    status: one.status,
    planned_date: one.scheduledDate && one.scheduledDate !== "—" ? one.scheduledDate : null,
    assigned_to: one.assignedTo && one.assignedTo !== "—" ? one.assignedTo : null,
    status_description: one.statusDescription,
    engineer_assigned_by: patchedLine.assigned_by,
  });
}

function patchOpenInstallationOrderServiceDetails(row, serviceId, patch) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  let matched = false;
  const nextItems = items.map((it) => {
    if (String(it.serviceId) !== String(serviceId)) return it;
    matched = true;
    return {
      ...it,
      status: patch.status ?? it.status,
      scheduledDate:
        patch.planned_date != null ? patch.planned_date || "—" : it.scheduledDate,
      assignedTo: patch.assigned_to ?? it.assignedTo,
      statusDescription: patch.status_description ?? it.statusDescription,
    };
  });
  if (!matched) return { ...row, ...patch };
  const next = {
    ...row,
    service_details: serializeUpcomingInstallationServiceDetails(nextItems),
  };
  if (patch.engineer_assigned_by) next.assigned_by = patch.engineer_assigned_by;
  return next;
}

/** `235803:12,13;;235268:14` → report ids for one service_id. */
export function parseOpenInstallationServiceReportIds(raw) {
  const map = new Map();
  for (const part of String(raw || "").split(";;")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    const serviceId = (colon === -1 ? trimmed : trimmed.slice(0, colon)).trim();
    const idsRaw = colon === -1 ? "" : trimmed.slice(colon + 1);
    if (!serviceId) continue;
    const ids = idsRaw
      .split(",")
      .map((id) => String(id).trim())
      .filter(Boolean);
    if (!ids.length) continue;
    const prev = map.get(serviceId) || [];
    map.set(serviceId, [...new Set([...prev, ...ids])]);
  }
  return map;
}

/** Saved `installation_reports.id` values for one service_id on this row. */
export function listOpenInstallationReportIdsForService(row, serviceId) {
  const id = String(serviceId || "").trim();
  if (!id) return [];
  return parseOpenInstallationServiceReportIds(row?.installation_report_ids).get(id) || [];
}

export function openInstallationRowHasInstallationReports(row) {
  const map = parseOpenInstallationServiceReportIds(row?.installation_report_ids);
  for (const ids of map.values()) {
    if (ids.length > 0) return true;
  }
  return false;
}

function openInstallationServiceStatusForId(row, serviceId) {
  const id = String(serviceId || "").trim();
  const details = parseUpcomingInstallationServiceDetails(row?.service_details);
  const hit = details.find((it) => String(it.serviceId || "").trim() === id);
  if (hit) {
    return effectiveOpenInstallationServiceStatus(row, hit);
  }
  if (details.length) return "";
  return effectiveOpenInstallationServiceStatus(
    row,
    id,
    row?.status || row?.service_status,
  );
}

/** View Report: only COMPLETED installation SRs that have an installation_reports row. */
export function listOpenInstallationCompletedReportServiceIds(row) {
  const ids = listUpcomingInstallationServiceIds(row);
  const fromDetails = parseUpcomingInstallationServiceDetails(row?.service_details)
    .map((it) => String(it.serviceId || "").trim())
    .filter(Boolean);
  const serviceIds = ids.length ? ids : fromDetails;
  return serviceIds.filter((id) => {
    if (openInstallationServiceStatusForId(row, id) !== "COMPLETED") return false;
    return listOpenInstallationReportIdsForService(row, id).length > 0;
  });
}

export function openInstallationRowHasCompletedInstallationReports(row) {
  return listOpenInstallationCompletedReportServiceIds(row).length > 0;
}