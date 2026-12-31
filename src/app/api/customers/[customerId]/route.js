import { getDbConnection } from "@/lib/db";
import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { ensureCustomersServiceColumns } from "@/lib/ensureCustomersServiceColumns";
import { ensureCustomersGemColumns } from "@/lib/ensureCustomersGemColumns";
import { ensureCustomerNotesLanguageColumn } from "@/lib/ensureCustomerNotesLanguageColumn";
import { latestFollowupNotesLanguageSelectSql } from "@/lib/customerFollowupNotesLanguage";
import { recordLeadReassignHistory } from "@/lib/bulkLeadReassignHistory";
import { reassignSalesLeadSource } from "@/lib/customerLeadReassign";
import { canManageCustomerLeadReassignRole, normalizeRoleKey } from "@/lib/roleKeyUtils";
import {
  resolveSalesLeadSourceUsername,
  salesLeadSourcesDiffer,
} from "@/lib/salesLeadSourceOptions";
import { customerPhoneLast10Sql } from "@/lib/metaLeadCustomerPhoneMatch";
import { fetchContactHierarchyCustomerIds } from "@/lib/customerHierarchyFollowups";

export async function GET(request, { params }) {
  const { customerId } = await params;

  try {
    const conn = await getDbConnection();
    await ensureCustomersServiceColumns(conn);
    await ensureCustomersGemColumns(conn);
    await ensureCustomerNotesLanguageColumn(conn);
    const [rows] = await conn.execute(
      `SELECT c.*,
        IF(EXISTS (
          SELECT 1 FROM neworder no
          INNER JOIN quotations_records qr ON no.quote_number = qr.quote_number
          WHERE qr.customer_id = c.customer_id
        ), 1, 0) AS has_order,
        (
          SELECT COUNT(DISTINCT no.order_id)
          FROM neworder no
          LEFT JOIN quotations_records qr ON no.quote_number = qr.quote_number
          WHERE (no.customer_id = c.customer_id OR qr.customer_id = c.customer_id)
            AND COALESCE(no.is_cancelled, 0) = 0
            AND (no.approval_status IS NULL OR no.approval_status <> 'rejected')
        ) AS order_count,
        ${latestFollowupNotesLanguageSelectSql}
       FROM customers c
       WHERE c.customer_id = ?
       LIMIT 1`,
      [customerId]
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Customer not found" },
        { status: 404 }
      );
    }

    const customer = rows[0];
    return NextResponse.json(customer);
  } catch (error) {
    console.error("Database query error:", error);
    return NextResponse.json(
      { error: "Failed to fetch customer data" },
      { status: 500 }
    );
  }
}

export async function PATCH(request, { params }) {
  const { customerId } = await params;
  const body = await request.json();
  const { lead_source, service_lead_source, gem_lead_source } = body;

  const payload = await getSessionPayload();
  const userRole = normalizeRoleKey(payload?.role);
  const assignedBy = String(payload?.username || "admin").trim() || "admin";
  const isServiceUser = userRole === "SERVICE SUPPORT" || userRole === "SERVICE HEAD";
  const canUpdateAllLeadFields = canManageCustomerLeadReassignRole(payload?.role);

  if (!payload) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isServiceUser && !canUpdateAllLeadFields && lead_source === undefined) {
    return NextResponse.json({ error: "Lead source is required." }, { status: 400 });
  }

  try {
    const conn = await getDbConnection();
    await ensureCustomersServiceColumns(conn);
    await ensureCustomersGemColumns(conn);

    let serviceLeadSourceColumn = true;
    let gemLeadSourceColumn = true;
    try {
      const [columns1] = await conn.execute("SHOW COLUMNS FROM customers LIKE 'service_lead_source'");
      serviceLeadSourceColumn = columns1.length > 0;
      const [columns2] = await conn.execute("SHOW COLUMNS FROM customers LIKE 'gem_lead_source'");
      gemLeadSourceColumn = columns2.length > 0;
    } catch {
      /* use defaults */
    }

    let selectQuery = `SELECT customer_id, first_name, last_name, phone, email, company, address, date_created,
      lead_source, sales_representative, assigned_to, service_lead_source,
      ${customerPhoneLast10Sql("customers")} AS phone_last10`;
    if (gemLeadSourceColumn) selectQuery += `, gem_lead_source`;
    selectQuery += ` FROM customers WHERE customer_id = ?`;
    const [currentRows] = await conn.execute(selectQuery, [customerId]);
    const prev = currentRows[0];
    if (!prev) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }

    // Same-phone duplicate customer IDs (last 10 digits) ko bhi wahi assignment mile,
    // taaki ek customer ke multiple generated IDs ek hi assignee par rahein.
    const primaryPhone10 = String(prev.phone_last10 || "").trim();
    let duplicateCustomers = [];
    if (primaryPhone10.length === 10) {
      const [duplicateRows] = await conn.execute(
        `SELECT customer_id, first_name, last_name, phone, email, company, address, date_created,
          lead_source, sales_representative, assigned_to, service_lead_source${
            gemLeadSourceColumn ? ", gem_lead_source" : ""
          }
         FROM customers
         WHERE customer_id <> ?
           AND ${customerPhoneLast10Sql("customers")} = ?
         ORDER BY customer_id ASC`,
        [customerId, primaryPhone10],
      );
      duplicateCustomers = duplicateRows;
    }

    const nextLeadRaw = String(lead_source || "").trim();
    if (!isServiceUser && lead_source !== undefined && !canUpdateAllLeadFields && !nextLeadRaw) {
      return NextResponse.json({ error: "Lead source is required." }, { status: 400 });
    }
    const canonicalLeadSource = nextLeadRaw
      ? await resolveSalesLeadSourceUsername(conn, nextLeadRaw)
      : "";
    const applySales = !isServiceUser && lead_source !== undefined && Boolean(canonicalLeadSource);

    const applyService =
      serviceLeadSourceColumn &&
      service_lead_source !== undefined &&
      (canUpdateAllLeadFields || isServiceUser);
    const nextService =
      service_lead_source === "" ? null : String(service_lead_source || "").trim() || null;

    const applyGem =
      gemLeadSourceColumn && gem_lead_source !== undefined && canUpdateAllLeadFields;
    const nextGem = gem_lead_source === "" ? null : String(gem_lead_source || "").trim() || null;

    const insertAssignmentFollowup = async (target, note) => {
      const customerName =
        [target.first_name, target.last_name].filter(Boolean).join(" ").trim() || "—";
      await conn.execute(
        `INSERT INTO customers_followup
         (customer_id, name, contact, email, next_followup_date, followed_date, comm_mode, notes, followed_by)
         VALUES (?, ?, ?, ?, NOW(), NULL, ?, ?, ?)`,
        [target.customer_id, customerName, target.phone || "", target.email || "", "System", note, assignedBy],
      );
      const [[followupRow]] = await conn.execute(
        `SELECT time_stamp FROM customers_followup WHERE customer_id = ? ORDER BY time_stamp DESC LIMIT 1`,
        [target.customer_id],
      );
      return followupRow?.time_stamp || new Date();
    };

    const applyAssignmentsToCustomer = async (target) => {
      let changed = false;

      if (applySales && salesLeadSourcesDiffer(target.lead_source, canonicalLeadSource)) {
        const did = await reassignSalesLeadSource(conn, {
          prev: target,
          customerId: target.customer_id,
          newLeadSource: canonicalLeadSource,
          assignedBy,
        });
        if (did) {
          target.lead_source = canonicalLeadSource;
          changed = true;
        }
      }

      if (applyService) {
        const prevService = String(target.service_lead_source || "").trim() || null;
        if (nextService !== prevService) {
          await conn.execute(
            `UPDATE customers SET service_lead_source = ? WHERE customer_id = ?`,
            [nextService, target.customer_id],
          );
          target.service_lead_source = nextService;
          changed = true;
          if (canUpdateAllLeadFields) {
            const note = `Service lead source changed from ${prevService || "—"} to ${nextService || "—"} by ${assignedBy}`;
            const eventAt = await insertAssignmentFollowup(target, note);
            await recordLeadReassignHistory(conn, {
              customer: target,
              leadType: "service",
              assignedFrom: prevService,
              assignedTo: nextService,
              assignedBy,
              validFrom: eventAt,
              followupTimeStamp: eventAt,
              source: "live",
            });
          }
        }
      }

      if (applyGem) {
        const prevGem = String(target.gem_lead_source || "").trim() || null;
        if (nextGem !== prevGem) {
          await conn.execute(
            `UPDATE customers SET gem_lead_source = ? WHERE customer_id = ?`,
            [nextGem, target.customer_id],
          );
          target.gem_lead_source = nextGem;
          changed = true;
          const note = `GEM lead source changed from ${prevGem || "—"} to ${nextGem || "—"} by ${assignedBy}`;
          const eventAt = await insertAssignmentFollowup(target, note);
          await recordLeadReassignHistory(conn, {
            customer: target,
            leadType: "gem",
            assignedFrom: prevGem,
            assignedTo: nextGem,
            assignedBy,
            validFrom: eventAt,
            followupTimeStamp: eventAt,
            source: "live",
          });
        }
      }

      return changed;
    };

    const hierarchyIds = await fetchContactHierarchyCustomerIds(conn, customerId);
    const targetsById = new Map();
    const addTargetRow = (row) => {
      if (row?.customer_id == null) return;
      targetsById.set(Number(row.customer_id), row);
    };
    addTargetRow(prev);
    for (const row of duplicateCustomers) addTargetRow(row);

    const missingHierarchyIds = hierarchyIds.filter((id) => !targetsById.has(Number(id)));
    if (missingHierarchyIds.length > 0) {
      const placeholders = missingHierarchyIds.map(() => "?").join(", ");
      const [hierarchyRows] = await conn.execute(
        `SELECT customer_id, first_name, last_name, phone, email, company, address, date_created,
          lead_source, sales_representative, assigned_to, service_lead_source${
            gemLeadSourceColumn ? ", gem_lead_source" : ""
          }
         FROM customers
         WHERE customer_id IN (${placeholders})`,
        missingHierarchyIds,
      );
      for (const row of hierarchyRows || []) addTargetRow(row);
    }

    let anyChange = false;
    for (const target of targetsById.values()) {
      if (await applyAssignmentsToCustomer(target)) anyChange = true;
    }

    if (!anyChange) {
      return NextResponse.json(
        { error: "No change was made — select a different assignee." },
        { status: 400 },
      );
    }

    const [updatedRows] = await conn.execute(
      `SELECT lead_source, service_lead_source${gemLeadSourceColumn ? ", gem_lead_source" : ""}
       FROM customers WHERE customer_id = ?`,
      [customerId],
    );

    return NextResponse.json({
      message: "Customer updated successfully.",
      customer: updatedRows[0] || null,
    });
  } catch (error) {
    console.error("Database update error:", error);
    return NextResponse.json(
      { error: error.sqlMessage || error.message || "Failed to update customer." },
      { status: 500 }
    );
  }
}