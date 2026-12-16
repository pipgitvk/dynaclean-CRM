import { getDbConnection } from "@/lib/db";
import {
  sqlTrimUtf8Eq,
  sqlTrimUtf8EqColumns,
  sqlUtf8HasText,
} from "@/lib/sqlUtf8Compare";
import {
  attachExpensesToServiceRows,
  fetchExpensesByServiceIds,
} from "@/lib/fetchExpenseDashboardRows";
import { ensureServiceReportStepsTable } from "@/lib/ensureServiceReportStepsTable";
import { ensureServiceQuickReportsTable } from "@/lib/ensureServiceQuickReportsTable";
import { ensureServiceVideoTable } from "@/lib/ensureServiceVideoTable";
import { ensureServiceRecordsCreatedByColumn } from "@/lib/ensureServiceRecordsCreatedByColumn";
import { ensureWarrantyProductRelocateAddressColumn } from "@/lib/ensureWarrantyProductRelocateAddressColumn";
import { enrichRowsWithLastMachineFollowup } from "@/lib/enrichSbiLastFollowup";
import {
  enrichOrderDeliveryAddress,
  enrichWarrantyRowsRelocationHistory,
} from "@/lib/serviceBeforeInstallationWpList";
import {
  fetchComplaintInstallationHistoryForSerials,
  fetchSerialComplaintsHistory,
} from "@/lib/serviceBeforeInstallationQueries";
import {
  listWarrantyProductsForCustomerId,
  resolveCustomerIdWpMatchKeys,
} from "@/lib/serviceBeforeInstallationFilterSql";

const CUSTOMER_HAS_ID = `c.customer_id IS NOT NULL AND c.customer_id > 0`;

async function resolveCustomerIdFromWarrantySerial(conn, serial) {
  const s = String(serial || "").trim();
  if (!s) return null;
  const phoneSql = `
    SELECT c.customer_id
    FROM warranty_products wp
    STRAIGHT_JOIN customers c ON ${sqlTrimUtf8EqColumns("c.phone", "wp.contact")}
    WHERE ${CUSTOMER_HAS_ID}
      AND ${sqlUtf8HasText("wp.contact")}
      AND ${sqlTrimUtf8Eq("wp.serial_number")}
    LIMIT 1`;
  const emailSql = `
    SELECT c.customer_id
    FROM warranty_products wp
    STRAIGHT_JOIN customers c ON ${sqlTrimUtf8EqColumns("c.email", "wp.email")}
    WHERE ${CUSTOMER_HAS_ID}
      AND ${sqlUtf8HasText("wp.email")}
      AND ${sqlTrimUtf8Eq("wp.serial_number")}
    LIMIT 1`;

  const [[phoneRows], [emailRows]] = await Promise.all([
    conn.execute(phoneSql, [s]),
    conn.execute(emailSql, [s]),
  ]);
  const id = phoneRows[0]?.customer_id ?? emailRows[0]?.customer_id;
  return id != null && Number(id) > 0 ? Number(id) : null;
}

function uniqueSerials(products, extraSerials, entrySerial) {
  const set = new Set();
  for (const p of products || []) {
    const sn = String(p?.serial_number || "").trim();
    if (sn) set.add(sn);
  }
  for (const sn of extraSerials || []) {
    const s = String(sn || "").trim();
    if (s) set.add(s);
  }
  const entry = String(entrySerial || "").trim();
  if (entry) set.add(entry);
  return [...set];
}

async function enrichMachineReportRows(conn, rows) {
  try {
    await enrichRowsWithLastMachineFollowup(conn, rows);
  } catch (err) {
    console.warn("[machine-reports] last followup enrich skipped:", err?.message || err);
  }
  try {
    await enrichOrderDeliveryAddress(conn, rows);
  } catch (err) {
    console.warn("[machine-reports] delivery address enrich skipped:", err?.message || err);
  }
  try {
    await enrichWarrantyRowsRelocationHistory(conn, rows);
  } catch (err) {
    console.warn("[machine-reports] relocation enrich skipped:", err?.message || err);
  }
  try {
    const expenseMap = await fetchExpensesByServiceIds(
      conn,
      rows.map((r) => r.service_id),
    );
    attachExpensesToServiceRows(rows, expenseMap);
  } catch (err) {
    console.warn("[machine-reports] expenses enrich skipped:", err?.message || err);
    for (const row of rows) {
      if (!Array.isArray(row.expenses)) row.expenses = [];
    }
  }
}

/** Machine-reports: all customer products + all complaints/installations (from entry serial). */
export async function fetchMachineReportsCustomerHistory(entrySerialNumber) {
  const entry_serial = String(entrySerialNumber || "").trim();
  if (!entry_serial) {
    return {
      meta: {
        entry_serial: "",
        customer_id: null,
        serial_number: "",
        model: null,
        customer_name: null,
        product_name: null,
        customer_address: null,
        delivery_address: null,
        product_count: 0,
      },
      products: [],
      data: [],
    };
  }

  const conn = await getDbConnection();
  await ensureServiceReportStepsTable();
  await ensureServiceQuickReportsTable();
  await ensureServiceVideoTable(conn);
  await ensureServiceRecordsCreatedByColumn(conn);
  await ensureWarrantyProductRelocateAddressColumn(conn);

  const customer_id = await resolveCustomerIdFromWarrantySerial(conn, entry_serial);
  if (!customer_id) {
    const single = await fetchSerialComplaintsHistory(entry_serial);
    return {
      meta: {
        ...single.meta,
        entry_serial,
        customer_id: null,
        product_count: 0,
      },
      products: [],
      data: single.data,
    };
  }

  const [products, matchKeys] = await Promise.all([
    listWarrantyProductsForCustomerId(conn, customer_id),
    resolveCustomerIdWpMatchKeys(conn, customer_id),
  ]);
  const serials = uniqueSerials(products, matchKeys?.serials, entry_serial);
  const data = await fetchComplaintInstallationHistoryForSerials(conn, serials, {
    completedOnly: false,
    limit: 500,
  });
  await enrichMachineReportRows(conn, data);

  const anchor =
    products.find(
      (p) =>
        String(p.serial_number || "").trim().toLowerCase() === entry_serial.toLowerCase(),
    ) || products[0];
  let meta = {
    entry_serial,
    customer_id,
    serial_number: entry_serial,
    model: anchor?.model ?? null,
    customer_name: anchor?.customer_name ?? null,
    product_name: anchor?.product_name ?? null,
    customer_address: anchor?.customer_address ?? null,
    delivery_address: null,
    product_count: products.length,
  };

  const firstData = data[0];
  if (firstData?.delivery_address) {
    meta = { ...meta, delivery_address: firstData.delivery_address };
  } else if (anchor) {
    await enrichOrderDeliveryAddress(conn, [anchor]);
    meta = { ...meta, delivery_address: anchor.delivery_address ?? null };
  }

  return { meta, products, data };
}