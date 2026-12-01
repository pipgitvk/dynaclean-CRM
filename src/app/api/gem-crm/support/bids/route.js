import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";
import {
  ensureBidNextFollowupDateColumn,
  ensureBidSubmitStatusColumns,
  ensureGemBidFollowupsTables,
} from "@/lib/gemBidFollowups";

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
    return true;
  } catch (e) {
    console.warn("[gem-crm/support/bids] dept manual columns:", e.message);
    return false;
  }
}

async function bidHasCallStatusColumn(conn) {
  try {
    const [tableInfo] = await conn.execute("DESCRIBE bids");
    const existing = new Set(tableInfo.map((row) => row.Field));
    if (existing.has("call_status")) return true;
    await conn.execute(
      "ALTER TABLE bids ADD COLUMN call_status ENUM('call', 'message', 'mail', 'google_meet') NULL",
    );
    return true;
  } catch (e) {
    console.warn("[gem-crm/support/bids] call_status column:", e.message);
    return false;
  }
}

/** Paginated bid rows for GEM Support detail views (SUPERADMIN). */
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isSuperAdminRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden — SUPERADMIN only" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const type = (searchParams.get("type") || "").toLowerCase();
    const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit"), 10) || 25));
    const search = (searchParams.get("search") || "").trim();
    const offset = (page - 1) * limit;

    const typeWhere = TYPE_WHERE[type];
    if (!typeWhere) {
      return NextResponse.json(
        {
          error: "Invalid type. Use all, submitted, won, lost, or cancelled.",
          success: false,
        },
        { status: 400 },
      );
    }

    const conditions = [typeWhere];
    const params = [];

    if (search) {
      conditions.push(`(
        b.bid_number LIKE ?
        OR b.gem_bid_no LIKE ?
        OR b.bid_title LIKE ?
        OR b.item_category LIKE ?
        OR b.model_id LIKE ?
        OR c.company LIKE ?
        OR c.email LIKE ?
        OR c.phone LIKE ?
        OR CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,'')) LIKE ?
      )`);
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;
    const conn = await getDbConnection();
    await ensureDeptManualColumns(conn);
    await ensureGemBidFollowupsTables(conn);
    await ensureBidSubmitStatusColumns(conn);
    const hasCallStatus = await bidHasCallStatusColumn(conn);
    const hasNextFollowup = await ensureBidNextFollowupDateColumn(conn);
    const callStatusSelect = hasCallStatus ? "b.call_status" : "NULL AS call_status";
    const nextFollowupSelect = hasNextFollowup
      ? "b.next_followup_date"
      : "NULL AS next_followup_date";

    const joinCustomers = search ? "LEFT JOIN customers c ON c.customer_id = b.customer_id" : "";

    const [countRows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM bids b ${joinCustomers} ${whereClause}`,
      params,
    );
    const total = Number(countRows[0]?.total) || 0;

    const selectExtra =
      type === "won"
        ? `, (
            SELECT o.totalamt
            FROM neworder o
            WHERE
              (
                b.order_id IS NOT NULL
                AND TRIM(b.order_id) != ''
                AND CAST(o.order_id AS CHAR) COLLATE utf8mb4_unicode_ci
                  = TRIM(CAST(b.order_id AS CHAR)) COLLATE utf8mb4_unicode_ci
              )
              OR o.bid_id = b.bid_id
            ORDER BY o.order_id DESC
            LIMIT 1
          ) AS order_totalamt`
        : "";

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
        b.item_category,
        b.customer_id,
        b.dept_company,
        b.dept_client_name,
        b.dept_contact,
        b.dept_email,
        b.model_id,
        b.bid_open_date,
        b.bidding_platform,
        b.bid_end_date,
        b.order_id,
        b.remarks,
        b.bid_document,
        b.product_upload_document,
        b.document_prepared_document,
        ${callStatusSelect},
        ${nextFollowupSelect},
        b.created_at,
        DATE(b.created_at) AS created_date,
        DATE(COALESCE(b.bid_open_date, b.created_at)) AS submission_date,
        COALESCE(b.bid_value, b.estimated_bid_value) AS total_bid_amount,
        c.company AS customer_company,
        c.email AS customer_email,
        c.phone AS customer_phone,
        c.state AS customer_state,
        TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name
        ${selectExtra}
      FROM bids b
      LEFT JOIN customers c ON c.customer_id = b.customer_id
      ${whereClause}
      ORDER BY b.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const [followupRows] = await conn.execute(
      `SELECT f.*, f.bid_id FROM gem_bid_followups f ORDER BY f.created_at DESC`,
    );
    const followupsByBid = new Map();
    for (const f of followupRows) {
      const id = f.bid_id;
      if (!followupsByBid.has(id)) followupsByBid.set(id, []);
      followupsByBid.get(id).push(f);
    }

    const data = rows.map((row) => {
      const list = followupsByBid.get(row.bid_id) || [];
      const latest = list[0] || null;
      return {
        ...row,
        followup_count: list.length,
        last_followup: latest,
        followups: list,
      };
    });

    return NextResponse.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/bids]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load bids", success: false },
      { status: 500 },
    );
  }
}