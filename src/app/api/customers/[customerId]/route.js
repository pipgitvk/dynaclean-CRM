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
      lead_source, sales_representative, assigned_to, service_lead_source`;
    if (gemLeadSourceColumn) selectQuery += `, gem_lead_source`;
    selectQuery += ` FROM customers WHERE customer_id = ?`;
    const [currentRows] = await conn.execute(selectQuery, [customerId]);
    const prev = currentRows[0];
    if (!prev) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }

    let anyChange = false;

    const applySalesLeadReassign = async (rawNext) => {
      const nextLead = String(rawNext || "").trim();
      if (!nextLead) return false;
      const canonical = await resolveSalesLeadSourceUsername(conn, nextLead);
      if (!salesLeadSourcesDiffer(prev.lead_source, canonical)) return false;
      const did = await reassignSalesLeadSource(conn, {
        prev,
        customerId,
        newLeadSource: canonical,
        assignedBy,
      });
      if (did) {
        prev.lead_source = canonical;
        return true;
      }
      return false;
    };

    if (!isServiceUser && lead_source !== undefined && canUpdateAllLeadFields) {
      if (await applySalesLeadReassign(lead_source)) anyChange = true;
    } else if (!isServiceUser && lead_source !== undefined && !canUpdateAllLeadFields) {
      const nextLead = String(lead_source || "").trim();
      if (!nextLead) {
        return NextResponse.json({ error: "Lead source is required." }, { status: 400 });
      }
      if (await applySalesLeadReassign(nextLead)) anyChange = true;
    }

    if (serviceLeadSourceColumn && service_lead_source !== undefined && canUpdateAllLeadFields) {
      const nextService =
        service_lead_source === "" ? null : String(service_lead_source || "").trim() || null;
      const prevService = prev.service_lead_source ? String(prev.service_lead_source).trim() : null;
      if (nextService !== prevService) {
        await conn.execute(
          `UPDATE customers SET service_lead_source = ? WHERE customer_id = ?`,
          [nextService, customerId],
        );
        const customerName =
          [prev.first_name, prev.last_name].filter(Boolean).join(" ").trim() || "—";
        const note = `Service lead source changed from ${prevService || "—"} to ${nextService || "—"} by ${assignedBy}`;
        await conn.execute(
          `INSERT INTO customers_followup
           (customer_id, name, contact, email, next_followup_date, followed_date, comm_mode, notes, followed_by)
           VALUES (?, ?, ?, ?, NOW(), NULL, ?, ?, ?)`,
          [customerId, customerName, prev.phone || "", prev.email || "", "System", note, assignedBy],
        );
        const [[followupRow]] = await conn.execute(
          `SELECT time_stamp FROM customers_followup WHERE customer_id = ? ORDER BY time_stamp DESC LIMIT 1`,
          [customerId],
        );
        const eventAt = followupRow?.time_stamp || new Date();
        await recordLeadReassignHistory(conn, {
          customer: prev,
          leadType: "service",
          assignedFrom: prevService,
          assignedTo: nextService,
          assignedBy,
          validFrom: eventAt,
          followupTimeStamp: eventAt,
          source: "live",
        });
        anyChange = true;
      }
    }

    if (gemLeadSourceColumn && gem_lead_source !== undefined && canUpdateAllLeadFields) {
      const nextGem = gem_lead_source === "" ? null : String(gem_lead_source || "").trim() || null;
      const prevGem = prev.gem_lead_source ? String(prev.gem_lead_source).trim() : null;
      if (nextGem !== prevGem) {
        await conn.execute(`UPDATE customers SET gem_lead_source = ? WHERE customer_id = ?`, [
          nextGem,
          customerId,
        ]);
        const customerName =
          [prev.first_name, prev.last_name].filter(Boolean).join(" ").trim() || "—";
        const note = `GEM lead source changed from ${prevGem || "—"} to ${nextGem || "—"} by ${assignedBy}`;
        await conn.execute(
          `INSERT INTO customers_followup
           (customer_id, name, contact, email, next_followup_date, followed_date, comm_mode, notes, followed_by)
           VALUES (?, ?, ?, ?, NOW(), NULL, ?, ?, ?)`,
          [customerId, customerName, prev.phone || "", prev.email || "", "System", note, assignedBy],
        );
        const [[followupRow]] = await conn.execute(
          `SELECT time_stamp FROM customers_followup WHERE customer_id = ? ORDER BY time_stamp DESC LIMIT 1`,
          [customerId],
        );
        const eventAt = followupRow?.time_stamp || new Date();
        await recordLeadReassignHistory(conn, {
          customer: prev,
          leadType: "gem",
          assignedFrom: prevGem,
          assignedTo: nextGem,
          assignedBy,
          validFrom: eventAt,
          followupTimeStamp: eventAt,
          source: "live",
        });
        anyChange = true;
      }
    } else if (isServiceUser && serviceLeadSourceColumn && service_lead_source !== undefined) {
      const nextService =
        service_lead_source === "" ? null : String(service_lead_source || "").trim() || null;
      const prevService = prev.service_lead_source ? String(prev.service_lead_source).trim() : null;
      if (nextService !== prevService) {
        await conn.execute(
          `UPDATE customers SET service_lead_source = ? WHERE customer_id = ?`,
          [nextService, customerId],
        );
        anyChange = true;
      }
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