import {
  sqlTrimUtf8EqColumns,
  sqlUtf8TrimExpr,
} from "@/lib/sqlUtf8Compare";
import { enrichRowsWithLastMachineFollowup } from "@/lib/enrichSbiLastFollowup";
import { ensureWarrantyProductRelocateAddressColumn } from "@/lib/ensureWarrantyProductRelocateAddressColumn";

export const RELOCATION_CHANGE_SOURCES = {
  INSTALLATION: "INSTALLATION",
  COMPLAINT: "COMPLAINT",
};

export function normalizeRelocationChangeSource(value) {
  const s = String(value || "").trim().toUpperCase();
  if (s === RELOCATION_CHANGE_SOURCES.INSTALLATION) {
    return RELOCATION_CHANGE_SOURCES.INSTALLATION;
  }
  if (s === RELOCATION_CHANGE_SOURCES.COMPLAINT) {
    return RELOCATION_CHANGE_SOURCES.COMPLAINT;
  }
  return "";
}

export function relocationChangeSourceFromServiceType(serviceType) {
  return normalizeRelocationChangeSource(serviceType);
}

export function relocationChangeSourceDisplayLabel(source) {
  const normalized = normalizeRelocationChangeSource(source);
  if (normalized === RELOCATION_CHANGE_SOURCES.INSTALLATION) return "Installation";
  if (normalized === RELOCATION_CHANGE_SOURCES.COMPLAINT) return "Complaint";
  return "";
}

export const WP_LIST_COLUMNS = `
       wp.id,
       wp.serial_number,
       wp.customer_name,
       wp.model,
       wp.product_name,
       wp.contact,
       wp.email,
       wp.contact_person,
       wp.customer_address,
       wp.state,
       wp.site_person,
       wp.site_contact,
       wp.site_email,
       wp.invoice_number,
       wp.invoice_date,
       wp.invoice_file,
       wp.installation_date,
       wp.warranty_period,
       wp.installed_address AS original_installed_address,
       wp.relocate_address,
       COALESCE(NULLIF(wp.relocate_address, ''), wp.installed_address) AS installed_address,
       wp.created_by AS registered_by,
       wp.created_at AS registered_at`;

export const WP_WARRANTY_END_SQL = `DATE_ADD(DATE(wp.installation_date), INTERVAL CAST(wp.warranty_period AS UNSIGNED) MONTH) AS warranty_end_date`;

const INSTALLATION_SR_ASSIGNED_OK = `UPPER(TRIM(COALESCE(sr.assigned_to, ''))) NOT IN ('', 'NOT ASSIGNED', 'UNASSIGNED')`;

function inClausePlaceholders(n) {
  return Array(n).fill("?").join(", ");
}

function normKey(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

/** Complaint modal: relocate site when set, else order delivery (Installation Address field). */
export function sbiComplaintInstallationAddressText(row) {
  const relocate = String(row?.relocate_address ?? "").trim();
  if (relocate) return relocate;
  return String(row?.delivery_address ?? "").trim();
}

/** Plain-text export / modal: delivery and relocate lines when present. */
export function sbiInstallationAddressText(row) {
  const delivery = String(row?.delivery_address ?? "").trim();
  const relocate = String(row?.relocate_address ?? "").trim();
  const lines = [];
  if (delivery) lines.push(`Delivery: ${delivery}`);
  if (relocate) lines.push(`Relocate: ${relocate}`);
  return lines.join("\n");
}

/** Fast page fetch — base columns only; call enrichTotalRegisteredRows after. */
export async function fetchTotalRegisteredBasePage(conn, where, baseParams, limit, skip) {
  const [rows] = await conn.execute(
    `SELECT
      ${WP_LIST_COLUMNS},
      ${WP_WARRANTY_END_SQL}
    FROM warranty_products wp
    INNER JOIN (
      SELECT wp.id
      FROM warranty_products wp
      ${where}
      ORDER BY wp.id DESC
      LIMIT ? OFFSET ?
    ) sel ON sel.id = wp.id
    ORDER BY wp.id DESC`,
    [...baseParams, limit, skip],
  );

  await enrichWarrantyRowsRelocationHistory(conn, rows);
  return rows;
}

/** Attach warranty_product_relocation_history per serial (current page rows only). */
export async function enrichWarrantyRowsRelocationHistory(conn, rows) {
  if (!rows?.length) return rows;
  const serials = [
    ...new Set(rows.map((row) => String(row.serial_number || "").trim()).filter(Boolean)),
  ];
  if (!serials.length) return rows;

  await ensureWarrantyProductRelocateAddressColumn(conn);

  const [relocationRows] = await conn.execute(
    `SELECT serial_number, previous_address, relocate_address, site_person, site_contact,
            site_email, site_person_designation, assign_followup_mode,
            relocated_by, relocated_at, change_source
     FROM warranty_product_relocation_history
     WHERE serial_number IN (${inClausePlaceholders(serials.length)})
     ORDER BY relocated_at ASC, id ASC`,
    serials,
  );
  const historyBySerial = new Map();
  for (const relocation of relocationRows) {
    const serial = String(relocation.serial_number || "").trim();
    if (!historyBySerial.has(serial)) historyBySerial.set(serial, []);
    historyBySerial.get(serial).push(relocation);
  }
  for (const row of rows) {
    row.relocation_history =
      historyBySerial.get(String(row.serial_number || "").trim()) || [];
  }
  return rows;
}

export function relocationHistoryContactEntries(row) {
  const history = Array.isArray(row?.relocation_history) ? row.relocation_history : [];
  return history.filter(
    (item) =>
      String(item?.site_person ?? "").trim() ||
      String(item?.site_contact ?? "").trim(),
  );
}

/** Most recent assign/confirm site contact (by relocated_at, then last row). */
export function latestRelocationSiteContact(row) {
  const entries = relocationHistoryContactEntries(row);
  if (!entries.length) return null;
  return entries.reduce((best, item) => {
    const t = item.relocated_at ? new Date(item.relocated_at).getTime() : 0;
    const bt = best?.relocated_at ? new Date(best.relocated_at).getTime() : 0;
    if (!best || t >= bt) return item;
    return best;
  }, null);
}

function isSubmittedAssignFollowup(value) {
  const mode = String(value || "").trim().toLowerCase();
  return mode === "call" || mode === "message";
}

/** Latest Assign-Service relocation row with follow-up saved (call / message). */
export function latestSubmittedAssignEntry(row) {
  const history = Array.isArray(row?.relocation_history) ? row.relocation_history : [];
  let latest = null;
  for (const item of history) {
    if (!isSubmittedAssignFollowup(item?.assign_followup_mode)) continue;
    const t = item?.relocated_at ? new Date(item.relocated_at).getTime() : 0;
    const bt = latest?.relocated_at ? new Date(latest.relocated_at).getTime() : 0;
    if (!latest || t >= bt) latest = item;
  }
  if (latest) return latest;
  if (isSubmittedAssignFollowup(row?.assign_followup_mode)) {
    return {
      site_person: row?.site_person,
      site_contact: row?.site_contact,
      site_person_designation: row?.site_person_designation,
      site_email: row?.site_email,
      relocate_address: row?.relocate_address,
      assign_followup_mode: row?.assign_followup_mode,
    };
  }
  return null;
}

export function rowHasSubmittedOpenInstallationAssignSite(row) {
  return latestSubmittedAssignEntry(row) != null;
}

/** Latest Assign-Service snapshot (follow-up saved). Empty if the form was never submitted. */
export function latestSubmittedAssignSiteContact(row) {
  const latest = latestSubmittedAssignEntry(row);
  if (!latest) return null;
  return {
    site_person: String(latest.site_person ?? "").trim(),
    site_contact: String(latest.site_contact ?? "").trim(),
    site_person_designation: String(latest.site_person_designation ?? "").trim(),
    site_email: String(latest.site_email ?? "").trim(),
  };
}

/** Order delivery address; after Assign Service submit prefer relocated site address. */
export function effectiveOpenInstallationDeliveryAddressForDisplay(
  row,
  { submittedOnly = false } = {},
) {
  const orderDelivery = String(row?.delivery_address ?? "").trim();
  if (submittedOnly) {
    const submitted = latestSubmittedAssignEntry(row);
    if (submitted) {
      const relocate = String(submitted.relocate_address ?? "").trim();
      if (relocate) return relocate;
    }
  }
  return orderDelivery;
}

/** Table/UI: show latest confirmed contact when present, else warranty registration. */
export function effectiveSiteContactForDisplay(row, { submittedOnly = false } = {}) {
  if (submittedOnly) {
    const submitted = latestSubmittedAssignSiteContact(row);
    return {
      site_person: submitted?.site_person || "",
      site_contact: submitted?.site_contact || "",
    };
  }
  const latest = latestRelocationSiteContact(row);
  if (latest) {
    return {
      site_person: String(latest.site_person ?? "").trim(),
      site_contact: String(latest.site_contact ?? "").trim(),
    };
  }
  const site_contact = String(
    row?.site_contact ?? row?.contact ?? "",
  ).trim();
  return {
    site_person: String(row?.site_person ?? row?.contact_person ?? "").trim(),
    site_contact,
  };
}

/** Site person block: name, contact, designation, email (omit empty fields in UI). */
export function effectiveSiteContactDetailsForDisplay(row, { submittedOnly = false } = {}) {
  if (submittedOnly) {
    const submitted = latestSubmittedAssignSiteContact(row);
    if (!submitted) {
      return { name: "", contact: "", designation: "", email: "" };
    }
    return {
      name: submitted.site_person,
      contact: submitted.site_contact,
      designation: submitted.site_person_designation,
      email: submitted.site_email,
    };
  }
  const { site_person: name, site_contact: contact } = effectiveSiteContactForDisplay(row);
  let designation = String(row?.site_person_designation ?? "").trim();
  let email = String(row?.site_email ?? row?.email ?? "").trim();

  const history = Array.isArray(row?.relocation_history) ? row.relocation_history : [];
  let latestMeta = null;
  for (const item of history) {
    const hasMeta =
      String(item?.site_person_designation ?? "").trim() ||
      String(item?.site_email ?? "").trim();
    if (!hasMeta) continue;
    const t = item?.relocated_at ? new Date(item.relocated_at).getTime() : 0;
    const bt = latestMeta?.relocated_at ? new Date(latestMeta.relocated_at).getTime() : 0;
    if (!latestMeta || t >= bt) latestMeta = item;
  }
  if (latestMeta) {
    const histDesignation = String(latestMeta.site_person_designation ?? "").trim();
    const histEmail = String(latestMeta.site_email ?? "").trim();
    if (histDesignation) designation = histDesignation;
    if (histEmail) email = histEmail;
  }

  return { name, contact, designation, email };
}

function normalizeAddressForComparison(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function addressesDiffer(a, b) {
  const left = normalizeAddressForComparison(a);
  const right = normalizeAddressForComparison(b);
  if (!right) return false;
  if (!left) return true;
  return left !== right;
}

/** History / relocate_address rows where the delivered/installed address actually changed. */
export function relocationHistoryAddressChangeEntries(row) {
  const history = Array.isArray(row?.relocation_history) ? row.relocation_history : [];
  return history.filter((item) =>
    addressesDiffer(item?.previous_address, item?.relocate_address),
  );
}

/** Full timeline for the history modal — every stored address change, no limit. */
export function allDeliveryAddressChangeEntries(row) {
  const fromHistory = relocationHistoryAddressChangeEntries(row);
  if (fromHistory.length) return fromHistory;
  const latest = latestDeliveryAddressChange(row);
  return latest ? [latest] : [];
}

export async function fetchDeliveryAddressChangeHistory(conn, serialNumber) {
  const serial = String(serialNumber || "").trim();
  if (!serial) return [];

  await ensureWarrantyProductRelocateAddressColumn(conn);

  const [wpRows] = await conn.execute(
    `SELECT installed_address, relocate_address, site_person, site_contact
     FROM warranty_products
     WHERE TRIM(serial_number) = TRIM(?)
     LIMIT 1`,
    [serial],
  );
  const wp = wpRows?.[0] || {};

  const [historyRows] = await conn.execute(
    `SELECT previous_address, relocate_address, site_person, site_contact,
            site_email, site_person_designation, assign_followup_mode,
            relocated_by, relocated_at, change_source
     FROM warranty_product_relocation_history
     WHERE TRIM(serial_number) = TRIM(?)
     ORDER BY relocated_at ASC, id ASC`,
    [serial],
  );

  return allDeliveryAddressChangeEntries({
    relocation_history: historyRows || [],
    relocate_address: wp.relocate_address,
    original_installed_address: wp.installed_address,
    delivery_address: wp.installed_address,
    site_person: wp.site_person,
    site_contact: wp.site_contact,
  });
}

export function latestDeliveryAddressChange(row) {
  const entries = relocationHistoryAddressChangeEntries(row);
  if (entries.length) {
    return entries.reduce((best, item) => {
      const t = item.relocated_at ? new Date(item.relocated_at).getTime() : 0;
      const bt = best?.relocated_at ? new Date(best.relocated_at).getTime() : 0;
      if (!best || t >= bt) return item;
      return best;
    }, null);
  }
  const relocate = String(row?.relocate_address ?? "").trim();
  const original = String(row?.original_installed_address ?? "").trim();
  if (relocate && addressesDiffer(original || row?.delivery_address, relocate)) {
    return {
      previous_address: original || String(row?.delivery_address ?? "").trim() || "",
      relocate_address: relocate,
      site_person: row?.site_person ?? "",
      site_contact: row?.site_contact ?? "",
    };
  }
  return null;
}

/** Table icon: only when delivery / installed address was relocated — not site-contact-only. */
export function rowHasRelocationDetails(row) {
  return latestDeliveryAddressChange(row) != null;
}

function parseSerialList(serialField) {
  return String(serialField || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Open-installation rows: wp site fields + relocation history from dispatch serials. */
export async function enrichOpenInstallationRowsWithWarrantySiteContact(conn, rows) {
  if (!rows?.length) return rows || [];
  const serials = [
    ...new Set(rows.flatMap((row) => parseSerialList(row.serial_number))),
  ];
  if (!serials.length) return rows;

  const placeholders = serials.map(() => "?").join(", ");
  const [wpRows] = await conn.execute(
    `SELECT serial_number, site_person, site_contact, site_email, site_person_designation
     FROM warranty_products
     WHERE TRIM(serial_number) IN (${placeholders})`,
    serials,
  );
  if (!wpRows?.length) return rows;

  await enrichWarrantyRowsRelocationHistory(conn, wpRows);

  const wpBySerial = new Map();
  for (const wp of wpRows) {
    wpBySerial.set(String(wp.serial_number || "").trim(), wp);
  }

  return rows.map((row) => {
    const rowSerials = parseSerialList(row.serial_number);
    if (!rowSerials.length) return row;

    let site_person = "";
    let site_contact = "";
    let site_email = "";
    let site_person_designation = "";
    const relocation_history = [];

    for (const serial of rowSerials) {
      const wp = wpBySerial.get(serial);
      if (!wp) continue;
      if (!site_person && String(wp.site_person || "").trim()) {
        site_person = String(wp.site_person).trim();
        site_contact = String(wp.site_contact || "").trim();
        site_email = String(wp.site_email || "").trim();
        site_person_designation = String(wp.site_person_designation || "").trim();
      }
      const hist = Array.isArray(wp.relocation_history) ? wp.relocation_history : [];
      relocation_history.push(...hist);
    }

    if (
      !site_person &&
      !site_contact &&
      !site_email &&
      !site_person_designation &&
      !relocation_history.length
    ) {
      return row;
    }

    return {
      ...row,
      site_person: site_person || row.site_person,
      site_contact: site_contact || row.site_contact,
      site_email: site_email || row.site_email,
      site_person_designation: site_person_designation || row.site_person_designation,
      relocation_history,
    };
  });
}

export async function fetchSimpleWarrantyProductPage(conn, where, baseParams, limit, skip) {
  const [rows] = await conn.execute(
    `SELECT
      ${WP_LIST_COLUMNS},
      ${WP_WARRANTY_END_SQL}
    FROM warranty_products wp
    ${where}
    ORDER BY wp.id DESC
    LIMIT ? OFFSET ?`,
    [...baseParams, limit, skip],
  );
  return rows;
}

/**
 * Enrich only the current page (~10 rows) using IN (...) on serial/invoice.
 * Avoid TRIM(CONVERT) joins across full customers/dispatch/service_records —
 * those blocked the pool (connectionLimit=5) and slowed every page.
 */
export async function enrichTotalRegisteredRows(conn, rows, options = {}) {
  if (!rows?.length) return rows;

  for (const row of rows) {
    if (row.customer_id === undefined) row.customer_id = null;
    if (row.order_id === undefined) row.order_id = null;
    if (row.order_sales_person === undefined) {
      row.order_sales_person = row.registered_by ?? null;
    }
    if (row.service_engineer === undefined) row.service_engineer = null;
    if (row.third_party_engineer === undefined) row.third_party_engineer = null;
    if (row.delivery_address === undefined) row.delivery_address = null;
    if (row.delivered_on === undefined) row.delivered_on = null;
    if (row.delivery_date === undefined) row.delivery_date = null;
    if (row.delivery_proof === undefined) row.delivery_proof = null;
    if (row.installation_report_ids === undefined) row.installation_report_ids = "";
  }

  try {
    await enrichTotalRegisteredRowsInner(conn, rows);
    if (options.matchRegisteredFollowupHistory) {
      await enrichRowsWithLastMachineFollowup(conn, rows, {
        includeCustomerFollowups: true,
        matchRegisteredFollowupHistory: true,
      });
    } else {
      await enrichRowsWithLastMachineFollowup(conn, rows);
    }
  } catch (err) {
    console.warn("[sbi enrich] skipped:", err?.message || err);
  }
  return rows;
}

async function enrichTotalRegisteredRowsInner(conn, rows) {
  const serials = [
    ...new Set(rows.map((r) => String(r.serial_number ?? "").trim()).filter(Boolean)),
  ];
  const invoices = [
    ...new Set(rows.map((r) => String(r.invoice_number ?? "").trim()).filter(Boolean)),
  ];
  const phones = [
    ...new Set(rows.map((r) => String(r.contact ?? "").trim()).filter(Boolean)),
  ];
  const emails = [
    ...new Set(
      rows
        .map((r) => String(r.email ?? "").trim().toLowerCase())
        .filter(Boolean),
    ),
  ];

  const rowsBySerial = new Map();
  for (const row of rows) {
    const key = normKey(row.serial_number);
    if (!key) continue;
    if (!rowsBySerial.has(key)) rowsBySerial.set(key, []);
    rowsBySerial.get(key).push(row);
  }

  // Sequential on purpose: keep pool usage to 1 connection for this request.
  if (serials.length) {
    await enrichEngineersBySerial(conn, serials, rowsBySerial);
    await enrichSalesByDispatchSerial(conn, serials, rowsBySerial);
    await enrichInstallationReportsBySerial(conn, serials, rowsBySerial);
  }
  if (invoices.length) {
    await enrichSalesByInvoice(conn, invoices, rows);
  }
  if (phones.length || emails.length) {
    await enrichCustomerIds(conn, phones, emails, rows);
  }

  return rows;
}

function engineerRank(status) {
  const s = String(status || "")
    .trim()
    .toUpperCase();
  return s === "COMPLETED" || s === "WORKED" ? 0 : 1;
}

async function enrichEngineersBySerial(conn, serials, rowsBySerial) {
  const [srRows] = await conn.execute(
    `SELECT
       sr.serial_number,
       sr.assigned_to,
       sr.assigned_to_type,
       sr.status,
       sr.service_id
     FROM service_records sr
     WHERE sr.serial_number IN (${inClausePlaceholders(serials.length)})
       AND UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
       AND ${INSTALLATION_SR_ASSIGNED_OK}`,
    serials,
  );

  const best = new Map();
  for (const r of srRows) {
    const key = normKey(r.serial_number);
    if (!key) continue;
    const kind =
      String(r.assigned_to_type || "")
        .trim()
        .toLowerCase() === "third_party"
        ? "third_party"
        : "internal";
    const cur = best.get(key) || {};
    const prev = cur[kind];
    const cand = {
      assigned_to: r.assigned_to,
      rank: engineerRank(r.status),
      service_id: Number(r.service_id) || 0,
    };
    if (
      !prev ||
      cand.rank < prev.rank ||
      (cand.rank === prev.rank && cand.service_id > prev.service_id)
    ) {
      cur[kind] = cand;
      best.set(key, cur);
    }
  }

  for (const [key, kinds] of best) {
    const targets = rowsBySerial.get(key);
    if (!targets) continue;
    for (const row of targets) {
      if (kinds.internal) row.service_engineer = kinds.internal.assigned_to;
      if (kinds.third_party) row.third_party_engineer = kinds.third_party.assigned_to;
    }
  }
}

async function enrichSalesByDispatchSerial(conn, serials, rowsBySerial) {
  const trimmedSerials = [
    ...new Set(serials.map((s) => String(s ?? "").trim()).filter(Boolean)),
  ];
  if (!trimmedSerials.length) return;

  const [salesRows] = await conn.execute(
    `SELECT
       ${sqlUtf8TrimExpr("d.serial_no")} AS serial_key,
       no.created_by,
       no.order_id,
       no.delivery_location AS delivery_address,
       DATE_FORMAT(NULLIF(no.delivered_on, '0000-00-00'), '%Y-%m-%d') AS delivered_on,
       DATE_FORMAT(NULLIF(no.delivery_date, '0000-00-00'), '%Y-%m-%d') AS delivery_date,
       no.delivery_proof AS delivery_proof
     FROM dispatch d
     INNER JOIN neworder no ON ${sqlTrimUtf8EqColumns("no.quote_number", "d.quote_number")}
     WHERE ${sqlUtf8TrimExpr("d.serial_no")} IN (${inClausePlaceholders(trimmedSerials.length)})
     ORDER BY no.id DESC`,
    trimmedSerials,
  );

  const seen = new Set();
  for (const r of salesRows) {
    const key = normKey(r.serial_key);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const targets = rowsBySerial.get(key);
    if (!targets) continue;
    const name = String(r.created_by || "").trim();
    const orderId = String(r.order_id ?? "").trim();
    const deliveryAddress = String(r.delivery_address || "").trim();
    const deliveredOn = r.delivered_on != null ? String(r.delivered_on).trim() : "";
    const deliveryDate = r.delivery_date != null ? String(r.delivery_date).trim() : "";
    const deliveryProof = r.delivery_proof != null ? String(r.delivery_proof).trim() : "";
    if (!name && !orderId && !deliveryAddress && !deliveredOn && !deliveryDate && !deliveryProof) {
      continue;
    }
    for (const row of targets) {
      if (name) row.order_sales_person = name;
      if (orderId) row.order_id = orderId;
      if (deliveryAddress) row.delivery_address = deliveryAddress;
      if (deliveredOn) row.delivered_on = deliveredOn;
      if (deliveryDate) row.delivery_date = deliveryDate;
      if (deliveryProof) row.delivery_proof = deliveryProof;
    }
  }
}

async function enrichInstallationReportsBySerial(conn, serials, rowsBySerial) {
  const trimmedSerials = [
    ...new Set(serials.map((s) => String(s ?? "").trim()).filter(Boolean)),
  ];
  if (!trimmedSerials.length) return;

  const [reportRows] = await conn.execute(
    `SELECT
       ${sqlUtf8TrimExpr("sr.serial_number")} AS serial_key,
       sr.service_id,
       GROUP_CONCAT(ir.id ORDER BY ir.id SEPARATOR ',') AS report_ids
     FROM service_records sr
     INNER JOIN installation_reports ir ON ir.service_id = sr.service_id
     WHERE UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
       AND ${sqlUtf8TrimExpr("sr.serial_number")} IN (${inClausePlaceholders(trimmedSerials.length)})
     GROUP BY serial_key, sr.service_id
     ORDER BY sr.service_id DESC`,
    trimmedSerials,
  );

  const partsBySerial = new Map();
  for (const r of reportRows || []) {
    const key = normKey(r.serial_key);
    const serviceId = String(r.service_id ?? "").trim();
    const reportIds = String(r.report_ids ?? "").trim();
    if (!key || !serviceId || !reportIds) continue;
    if (!partsBySerial.has(key)) partsBySerial.set(key, []);
    partsBySerial.get(key).push(`${serviceId}:${reportIds}`);
  }

  for (const [key, parts] of partsBySerial) {
    const targets = rowsBySerial.get(key);
    if (!targets?.length) continue;
    const blob = parts.join(";;");
    const primaryServiceId = parts[0]?.split(":")[0]?.trim() || "";
    for (const row of targets) {
      row.installation_report_ids = blob;
      if (!String(row.service_id || "").trim() && primaryServiceId) {
        row.service_id = primaryServiceId;
      }
    }
  }
}

async function enrichSalesByInvoice(conn, invoices, rows) {
  const trimmedInvoices = [
    ...new Set(invoices.map((i) => String(i ?? "").trim()).filter(Boolean)),
  ];
  if (!trimmedInvoices.length) return;

  const [salesRows] = await conn.execute(
    `SELECT
       ${sqlUtf8TrimExpr("no.invoice_number")} AS invoice_key,
       no.created_by,
       no.order_id,
       no.delivery_location AS delivery_address,
       DATE_FORMAT(NULLIF(no.delivered_on, '0000-00-00'), '%Y-%m-%d') AS delivered_on,
       DATE_FORMAT(NULLIF(no.delivery_date, '0000-00-00'), '%Y-%m-%d') AS delivery_date,
       no.delivery_proof AS delivery_proof
     FROM neworder no
     WHERE ${sqlUtf8TrimExpr("no.invoice_number")} IN (${inClausePlaceholders(trimmedInvoices.length)})
     ORDER BY no.id DESC`,
    trimmedInvoices,
  );

  const byInvoice = new Map();
  for (const r of salesRows) {
    const key = normKey(r.invoice_key);
    if (!key || byInvoice.has(key)) continue;
    byInvoice.set(key, {
      name: String(r.created_by || "").trim(),
      order_id: String(r.order_id ?? "").trim(),
      delivery_address: String(r.delivery_address || "").trim(),
      delivered_on: r.delivered_on != null ? String(r.delivered_on).trim() : "",
      delivery_date: r.delivery_date != null ? String(r.delivery_date).trim() : "",
      delivery_proof: r.delivery_proof != null ? String(r.delivery_proof).trim() : "",
    });
  }

  for (const row of rows) {
    const hit = byInvoice.get(normKey(row.invoice_number));
    if (!hit) continue;
    if (!String(row.order_sales_person || "").trim() && hit.name) {
      row.order_sales_person = hit.name;
    }
    if (!String(row.order_id || "").trim() && hit.order_id) {
      row.order_id = hit.order_id;
    }
    if (!String(row.delivery_address || "").trim() && hit.delivery_address) {
      row.delivery_address = hit.delivery_address;
    }
    if (!String(row.delivered_on || "").trim() && hit.delivered_on) {
      row.delivered_on = hit.delivered_on;
    }
    if (!String(row.delivery_date || "").trim() && hit.delivery_date) {
      row.delivery_date = hit.delivery_date;
    }
    if (!String(row.delivery_proof || "").trim() && hit.delivery_proof) {
      row.delivery_proof = hit.delivery_proof;
    }
  }
}

async function enrichCustomerIds(conn, phones, emails, rows) {
  const clauses = [];
  const params = [];
  if (phones.length) {
    clauses.push(`c.phone IN (${inClausePlaceholders(phones.length)})`);
    params.push(...phones);
  }
  if (emails.length) {
    clauses.push(`LOWER(TRIM(c.email)) IN (${inClausePlaceholders(emails.length)})`);
    params.push(...emails);
  }
  if (!clauses.length) return;

  const [customers] = await conn.execute(
    `SELECT c.customer_id, c.phone, c.email
     FROM customers c
     WHERE ${clauses.join(" OR ")}
     LIMIT 500`,
    params,
  );

  const byPhone = new Map();
  const byEmail = new Map();
  for (const c of customers) {
    const phone = normKey(c.phone);
    const email = normKey(c.email);
    if (phone && !byPhone.has(phone)) byPhone.set(phone, c.customer_id);
    if (email && !byEmail.has(email)) byEmail.set(email, c.customer_id);
  }

  for (const row of rows) {
    const existing = Number(row.customer_id);
    if (Number.isFinite(existing) && existing > 0) continue;
    row.customer_id =
      byPhone.get(normKey(row.contact)) ?? byEmail.get(normKey(row.email)) ?? null;
  }
}

/** Fills delivery_address from dispatch serial / invoice for list rows (e.g. open complaints). */
export async function enrichOrderDeliveryAddress(conn, rows) {
  if (!rows?.length) return rows;
  for (const row of rows) {
    if (row.delivery_address === undefined) row.delivery_address = null;
  }
  const serials = [
    ...new Set(rows.map((r) => String(r.serial_number ?? "").trim()).filter(Boolean)),
  ];
  const invoices = [
    ...new Set(rows.map((r) => String(r.invoice_number ?? "").trim()).filter(Boolean)),
  ];
  if (!serials.length && !invoices.length) return rows;

  const rowsBySerial = new Map();
  for (const row of rows) {
    const key = normKey(row.serial_number);
    if (!key) continue;
    if (!rowsBySerial.has(key)) rowsBySerial.set(key, []);
    rowsBySerial.get(key).push(row);
  }

  try {
    if (serials.length) await enrichSalesByDispatchSerial(conn, serials, rowsBySerial);
    if (invoices.length) await enrichSalesByInvoice(conn, invoices, rows);
  } catch (err) {
    console.warn("[sbi delivery address] enrich skipped:", err?.message || err);
  }
  return rows;
}
