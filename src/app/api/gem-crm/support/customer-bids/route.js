import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  assertGemSupportApiAccess,
  appendGemSupportBidEmployeeFilter,
  gemSupportBidScopeForPayload,
} from "@/lib/gemCrmAuth";
import {
  ensureBidNextFollowupDateColumn,
  ensureBidSubmitStatusColumns,
  ensureGemBidFollowupsTables,
} from "@/lib/gemBidFollowups";
import {
  GEM_BID_COMPANY_EXPR,
  GEM_BID_CONTACT_EXPR,
  GEM_BID_CONTACT_DIGITS_EXPR,
} from "@/lib/gemBidCustomerGroup";
import { ensureGemCustomersTable } from "@/lib/gemCustomers";
import {
  GEM_SUPPORT_BID_CREATOR_JOINS,
  GEM_SUPPORT_BID_CREATOR_SELECT,
} from "@/lib/gemSupportBidSelect";

const TYPE_WHERE = {
  all: "1=1",
  submitted: "1=1",
  won: "LOWER(TRIM(b.bid_status)) = 'won'",
  lost: "LOWER(TRIM(b.bid_status)) = 'lost'",
  cancelled: "LOWER(TRIM(COALESCE(b.bid_status, ''))) = 'cancelled'",
};

const DEPT_MANUAL_COLUMNS = [
  { name: "dept_company", type: "VARCHAR(255) NULL" },
  { name: "dept_client_name", type: "VARCHAR(255) NULL" },
  { name: "dept_contact", type: "VARCHAR(128) NULL" },
  { name: "dept_email", type: "VARCHAR(255) NULL" },
  { name: "dept_designation", type: "VARCHAR(128) NULL" },
];

async function ensureDeptManualColumns(conn) {
  try {
    const [tableInfo] = await conn.execute("DESCRIBE bids");
    const existing = new Set(tableInfo.map((row) => row.Field));
    for (const { name, type } of DEPT_MANUAL_COLUMNS) {
      if (!existing.has(name)) {
        await conn.execute(`ALTER TABLE bids ADD COLUMN ${name} ${type}`);
      }
    }
  } catch (e) {
    console.warn("[gem-crm/support/customer-bids] dept columns:", e.message);
  }
}

/**
 * GET — every bid belonging to one customer (company + contact).
 * Query: type, company, contact
 */
export async function GET(req) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;
    const bidScope = await gemSupportBidScopeForPayload(payload);

    const { searchParams } = new URL(req.url);
    const type = (searchParams.get("type") || "submitted").toLowerCase();
    const company = (searchParams.get("company") || "").trim();
    const contact = (searchParams.get("contact") || "").trim();

    const typeWhere = TYPE_WHERE[type];
    if (!typeWhere) {
      return NextResponse.json(
        { error: "Invalid type. Use all, submitted, won, lost, or cancelled." },
        { status: 400 },
      );
    }
    if (!company && !contact) {
      return NextResponse.json(
        { error: "company or contact is required" },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    await ensureDeptManualColumns(conn);
    await ensureGemBidFollowupsTables(conn);
    await ensureBidSubmitStatusColumns(conn);
    await ensureGemCustomersTable(conn);
    const hasNextFollowup = await ensureBidNextFollowupDateColumn(conn);
    const nextFollowupSelect = hasNextFollowup
      ? "b.next_followup_date"
      : "NULL AS next_followup_date";

    const extraConditions = [];
    const extraParams = [];
    appendGemSupportBidEmployeeFilter(extraConditions, extraParams, bidScope);
    const scopeSql = extraConditions.length ? ` AND ${extraConditions.join(" AND ")}` : "";

    const [rows] = await conn.execute(
      `SELECT
        b.bid_id,
        b.bid_number,
        b.gem_bid_no,
        b.bid_title,
        b.bid_status,
        b.bid_submit_status,
        b.estimated_bid_value,
        b.bid_value,
        b.ra_last_price,
        b.total_quantity,
        b.item_category,
        b.model_id,
        b.customer_id,
        b.dept_company,
        b.dept_client_name,
        b.dept_contact,
        b.dept_email,
        b.dept_designation,
        b.bid_open_date,
        b.bid_end_date,
        b.order_id,
        b.remarks,
        b.bid_document,
        b.product_upload_document,
        b.document_prepared_document,
        ${nextFollowupSelect},
        ${GEM_SUPPORT_BID_CREATOR_SELECT}
        b.created_at,
        DATE(b.created_at) AS created_date,
        DATE(COALESCE(b.bid_open_date, b.created_at)) AS submission_date,
        COALESCE(b.bid_value, b.estimated_bid_value) AS total_bid_amount,
        c.company AS customer_company,
        c.email AS customer_email,
        c.phone AS customer_phone,
        c.state AS customer_state,
        TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name,
        (
          SELECT gc.gem_customer_id
          FROM gem_customers gc
          WHERE gc.company_name = ${GEM_BID_COMPANY_EXPR}
            AND gc.contact = ${GEM_BID_CONTACT_DIGITS_EXPR}
          LIMIT 1
        ) AS gem_customer_id
      FROM bids b
      LEFT JOIN customers c ON c.customer_id = b.customer_id
      ${GEM_SUPPORT_BID_CREATOR_JOINS}
      WHERE ${typeWhere}
        AND ${GEM_BID_COMPANY_EXPR} = ?
        AND ${GEM_BID_CONTACT_EXPR} = ?${scopeSql}
      ORDER BY b.created_at DESC, b.bid_id DESC
      LIMIT 200`,
      [company, contact, ...extraParams],
    );

    const bidIds = rows.map((r) => r.bid_id);
    const followupsByBid = new Map();
    if (bidIds.length) {
      const placeholders = bidIds.map(() => "?").join(",");
      const [followupRows] = await conn.execute(
        `SELECT * FROM gem_bid_followups
         WHERE bid_id IN (${placeholders})
         ORDER BY created_at DESC`,
        bidIds,
      );
      for (const f of followupRows) {
        const list = followupsByBid.get(f.bid_id) || [];
        list.push(f);
        followupsByBid.set(f.bid_id, list);
      }
    }

    const data = rows.map((row) => {
      const list = followupsByBid.get(row.bid_id) || [];
      return {
        ...row,
        followup_count: list.length,
        last_followup: list[0] || null,
        followups: list,
      };
    });

    return NextResponse.json({ success: true, data, total: data.length });
  } catch (error) {
    console.error("[gem-crm/support/customer-bids]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load customer bids" },
      { status: 500 },
    );
  }
}
