import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import {
  BID_FOLLOWUP_CALL_STATUSES,
  datetimeLocalToMysql,
  ensureGemBidFollowupsTables,
  isNextFollowupBeforeFollowed,
} from "@/lib/gemBidFollowups";
import {
  closesBidSubmitPipeline,
  normalizeBidSubmitStatus,
} from "@/lib/gemBidSubmitStatus";
import { validateFinancialRankingForm } from "@/lib/gemBidFinancialRanking";
import { BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS } from "@/lib/gemBidsPaymentFollowup";
import { normalizeGemCrmOrderIdInput, pickGemCrmOrderId } from "@/lib/gemCrmOrderId";
import { ensureNeworderOrderExists } from "@/lib/gemPaymentFollowupNeworder";

async function bidExists(conn, bidId) {
  const [rows] = await conn.execute(`SELECT bid_id FROM bids WHERE bid_id = ? LIMIT 1`, [bidId]);
  return rows.length > 0;
}

export async function GET(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });

    const conn = await getDbConnection();
    await ensureGemBidFollowupsTables(conn);
    if (!(await bidExists(conn, bidId))) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    const [followups] = await conn.execute(
      `SELECT * FROM gem_bid_followups WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );

    let bid_financial = null;
    try {
      const [bidRows] = await conn.execute(
        `SELECT
          financial_our_position,
          financial_our_price,
          financial_l1_name,
          financial_l1_price,
          financial_l2_name,
          financial_l2_price,
          financial_l3_name,
          financial_l3_price
         FROM bids WHERE bid_id = ? LIMIT 1`,
        [bidId],
      );
      bid_financial = bidRows[0] || null;
    } catch {
      bid_financial = null;
    }

    return NextResponse.json({ success: true, data: followups, bid_financial });
  } catch (error) {
    console.error("[gem-crm/support/bids followups GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load follow-ups", success: false },
      { status: 500 },
    );
  }
}

export async function POST(req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });

    const body = await req.json();
    const note = String(body.note || "").trim();
    if (!note) return NextResponse.json({ error: "Follow-up note is required" }, { status: 400 });

    let call_status = body.call_status ? String(body.call_status).toLowerCase().trim() : null;
    if (!call_status) {
      return NextResponse.json(
        { error: "Communication mode is required", success: false },
        { status: 400 },
      );
    }
    if (!BID_FOLLOWUP_CALL_STATUSES.includes(call_status)) {
      return NextResponse.json({ error: "Invalid communication mode", success: false }, { status: 400 });
    }

    const hasBidSubmitStatusKey = Object.hasOwn(body, "bid_submit_status");
    let bid_submit_status = null;
    if (hasBidSubmitStatusKey && body.bid_submit_status != null && String(body.bid_submit_status).trim() !== "") {
      bid_submit_status = normalizeBidSubmitStatus(body.bid_submit_status);
      if (!bid_submit_status) {
        return NextResponse.json({ error: "Invalid bid submit status" }, { status: 400 });
      }
    }

    let hasNextFollowupKey = Object.hasOwn(body, "next_followup_date");
    let next_followup_date = null;
    let financialRankingJson = null;
    if (bid_submit_status === "financial_completed") {
      const checked = validateFinancialRankingForm(body.financial_ranking || {});
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400 });
      }
      financialRankingJson = JSON.stringify(checked.data);
    }

    if (bid_submit_status && closesBidSubmitPipeline(bid_submit_status)) {
      hasNextFollowupKey = true;
      next_followup_date = null;
    } else if (hasNextFollowupKey) {
      const raw = body.next_followup_date;
      if (raw != null && String(raw).trim() !== "") {
        next_followup_date = datetimeLocalToMysql(raw);
        if (!next_followup_date) {
          return NextResponse.json({ error: "Invalid next follow-up date" }, { status: 400 });
        }
      }
    }

    const followedFromBody =
      body.followed_date != null && String(body.followed_date).trim() !== ""
        ? datetimeLocalToMysql(body.followed_date)
        : null;
    const followed_date = followedFromBody || datetimeLocalToMysql(new Date().toISOString());

    if (next_followup_date && isNextFollowupBeforeFollowed(next_followup_date, followed_date)) {
      return NextResponse.json(
        { error: "Next follow-up cannot be earlier than followed date" },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    await ensureGemBidFollowupsTables(conn);
    if (!(await bidExists(conn, bidId))) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    let orderIdToSave = null;
    if (bid_submit_status === BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS) {
      const [bidOrderRows] = await conn.execute(
        `SELECT order_id FROM bids WHERE bid_id = ? LIMIT 1`,
        [bidId],
      );
      const orderFromBody = normalizeGemCrmOrderIdInput(body);
      const orderExisting = pickGemCrmOrderId(bidOrderRows[0]);
      const orderId = orderFromBody || orderExisting;
      if (!orderId) {
        return NextResponse.json(
          { error: "Order ID is required when status is Order confirmed", success: false },
          { status: 400 },
        );
      }
      const orderCheck = await ensureNeworderOrderExists(conn, orderId);
      if (!orderCheck.ok) {
        return NextResponse.json({ error: orderCheck.error, success: false }, { status: 400 });
      }
      if (orderFromBody) orderIdToSave = orderFromBody;
    }

    const insertSql = financialRankingJson
      ? `INSERT INTO gem_bid_followups (bid_id, note, call_status, bid_submit_status, next_followup_date, followed_date, created_by, financial_ranking_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      : `INSERT INTO gem_bid_followups (bid_id, note, call_status, bid_submit_status, next_followup_date, followed_date, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const insertParams = financialRankingJson
      ? [
          bidId,
          note,
          call_status,
          bid_submit_status,
          next_followup_date,
          followed_date,
          payload.username || null,
          financialRankingJson,
        ]
      : [
          bidId,
          note,
          call_status,
          bid_submit_status,
          next_followup_date,
          followed_date,
          payload.username || null,
        ];
    try {
      await conn.execute(insertSql, insertParams);
    } catch (e) {
      if (!financialRankingJson) throw e;
      await conn.execute(
        `INSERT INTO gem_bid_followups (bid_id, note, call_status, bid_submit_status, next_followup_date, followed_date, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        insertParams.slice(0, 7),
      );
    }

    const bidUpdates = [];
    const bidParams = [];
    if (call_status) {
      bidUpdates.push("call_status = ?");
      bidParams.push(call_status);
    }
    if (hasNextFollowupKey) {
      if (next_followup_date != null) {
        bidUpdates.push("next_followup_date = ?");
        bidParams.push(next_followup_date);
      } else {
        bidUpdates.push("next_followup_date = NULL");
      }
    }
    if (hasBidSubmitStatusKey) {
      if (bid_submit_status) {
        bidUpdates.push("bid_submit_status = ?");
        bidParams.push(bid_submit_status);
      } else {
        bidUpdates.push("bid_submit_status = NULL");
      }
    }
    if (orderIdToSave) {
      bidUpdates.push("order_id = ?");
      bidParams.push(orderIdToSave);
    }
    if (financialRankingJson) {
      try {
        const fin = JSON.parse(financialRankingJson);
        bidUpdates.push(
          "financial_our_position = ?",
          "financial_our_price = ?",
          "financial_l1_name = ?",
          "financial_l1_price = ?",
          "financial_l2_name = ?",
          "financial_l2_price = ?",
          "financial_l3_name = ?",
          "financial_l3_price = ?",
        );
        bidParams.push(
          fin.our_position,
          fin.our_price,
          fin.l1.name,
          fin.l1.price,
          fin.l2.name,
          fin.l2.price,
          fin.l3.name,
          fin.l3.price,
        );
      } catch {
        /* ignore */
      }
    }
    if (bidUpdates.length) {
      try {
        await conn.execute(`UPDATE bids SET ${bidUpdates.join(", ")} WHERE bid_id = ?`, [
          ...bidParams,
          bidId,
        ]);
      } catch {
        /* columns may be missing on old DB */
      }
    }

    const [followups] = await conn.execute(
      `SELECT * FROM gem_bid_followups WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );

    let bidNextFollowup = null;
    try {
      const [bidRows] = await conn.execute(
        `SELECT next_followup_date FROM bids WHERE bid_id = ? LIMIT 1`,
        [bidId],
      );
      bidNextFollowup = bidRows[0]?.next_followup_date ?? null;
    } catch {
      /* column may be missing */
    }

    return NextResponse.json({
      success: true,
      data: followups,
      next_followup_date: bidNextFollowup,
    });
  } catch (error) {
    console.error("[gem-crm/support/bids followups POST]", error);
    return NextResponse.json(
      { error: error.message || "Failed to save follow-up", success: false },
      { status: 500 },
    );
  }
}