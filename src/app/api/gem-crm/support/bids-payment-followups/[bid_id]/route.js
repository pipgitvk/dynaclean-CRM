import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import {
  bidsPaymentFollowupOrderId,
  DISPATCH_STATUSES,
  ensureBidsPaymentFollowupTables,
  getOrCreateBidsPaymentFollowupMetaId,
  PAYMENT_CALL_STATUSES,
  syncBidsPaymentMetaOrderIdFromBid,
} from "@/lib/gemBidsPaymentFollowup";
import { normalizePaymentStatus } from "@/lib/gemPaymentFollowups";
import { metaRemainingFields } from "@/lib/gemPaymentFollowupPartialSave";
import { loadEligibleBidForPaymentFollowup } from "@/lib/gemBidsPaymentFollowupApi";
import {
  fetchNeworderPaymentRow,
  mergeNeworderPaymentIntoFollowupRow,
} from "@/lib/gemPaymentFollowupNeworder";
import { pickGemCrmOrderId } from "@/lib/gemCrmOrderId";

function bidDisplayLabel(row) {
  return row.bid_number?.trim() || row.gem_bid_no?.trim() || `Bid #${row.bid_id}`;
}

function buildPayload(bidRow, meta, neworderRow = null) {
  const company =
    bidRow.dept_company?.trim() || bidRow.customer_company?.trim() || null;
  const client =
    bidRow.dept_client_name?.trim() || bidRow.customer_contact_name?.trim() || null;
  const orderId = bidsPaymentFollowupOrderId(bidRow, meta);
  const base = {
    bid_id: bidRow.bid_id,
    link_code: bidDisplayLabel(bidRow),
    bid_number: bidRow.bid_number,
    gem_bid_no: bidRow.gem_bid_no,
    bid_title: bidRow.bid_title,
    customer_id: bidRow.customer_id,
    department: {
      company,
      client_name: client,
      contact: bidRow.dept_contact?.trim() || bidRow.customer_phone?.trim() || null,
      email: bidRow.dept_email?.trim() || bidRow.customer_email?.trim() || null,
    },
    product_model: bidRow.model_id || bidRow.bid_title || null,
    order_date: bidRow.created_at,
    order_value: parseFloat(bidRow.bid_value) || parseFloat(bidRow.estimated_bid_value) || 0,
    order_id: orderId,
    gem_order_id: orderId,
    po_number: meta?.po_number || null,
    payment_status: normalizePaymentStatus(meta?.payment_status),
    ...metaRemainingFields(meta),
    payment_expected_date: meta?.payment_expected_date || null,
    dispatch_status: meta?.dispatch_status || "pending",
    call_status: meta?.call_status || null,
    next_followup_date: meta?.next_followup_date || null,
    meta_id: meta?.id || null,
    source_type: "bid",
  };
  return mergeNeworderPaymentIntoFollowupRow(base, neworderRow);
}

export async function GET(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) {
      return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureBidsPaymentFollowupTables(conn);

    const bidRow = await loadEligibleBidForPaymentFollowup(conn, bidId, auth.payload);
    if (!bidRow) {
      return NextResponse.json({ error: "Not found — order confirmed bid only" }, { status: 404 });
    }

    const metaId = await getOrCreateBidsPaymentFollowupMetaId(conn, bidId, bidRow);
    const [metaRows] = await conn.execute(`SELECT * FROM bids_payment_followup_meta WHERE id = ?`, [
      metaId,
    ]);
    let meta = metaRows[0];
    meta = await syncBidsPaymentMetaOrderIdFromBid(conn, metaId, bidRow, meta);

    const linkedOrderId = pickGemCrmOrderId(bidRow, meta);
    const neworderRow = linkedOrderId
      ? await fetchNeworderPaymentRow(conn, linkedOrderId)
      : null;

    const [followups] = await conn.execute(
      `SELECT * FROM bids_payment_followup WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );
    const [documents] = await conn.execute(
      `SELECT * FROM bids_payment_followup_documents WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );

    return NextResponse.json({
      success: true,
      data: {
        ...buildPayload(bidRow, meta, neworderRow),
        followups,
        documents,
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/bids-payment-followups GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load", success: false },
      { status: 500 },
    );
  }
}

export async function PATCH(req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) {
      return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });
    }

    const body = await req.json();
    const conn = await getDbConnection();
    await ensureBidsPaymentFollowupTables(conn);

    const bidRow = await loadEligibleBidForPaymentFollowup(conn, bidId, auth.payload);
    if (!bidRow) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const triesPaymentEdit =
      body.payment_status != null ||
      body.partial_paid_amount !== undefined ||
      body.payment_partial_amount !== undefined ||
      body.payment_expected_date !== undefined;
    if (triesPaymentEdit) {
      return NextResponse.json(
        {
          error:
            "Payment status and amount come from New Order — update the CRM order or set Order ID on bid follow-up (Order confirmed).",
        },
        { status: 400 },
      );
    }
    if (body.order_id !== undefined || body.gem_order_id !== undefined) {
      return NextResponse.json(
        { error: "Order ID is set on bid follow-up when status is Order confirmed, not here." },
        { status: 400 },
      );
    }

    const metaId = await getOrCreateBidsPaymentFollowupMetaId(conn, bidId, bidRow);

    const updates = [];
    const values = [];

    if (body.po_number !== undefined) {
      updates.push("po_number = ?");
      values.push(body.po_number ? String(body.po_number).trim() : null);
    }
    if (body.dispatch_status !== undefined) {
      const ds = String(body.dispatch_status).toLowerCase();
      if (!DISPATCH_STATUSES.includes(ds)) {
        return NextResponse.json({ error: "Invalid dispatch status" }, { status: 400 });
      }
      updates.push("dispatch_status = ?");
      values.push(ds);
    }
    if (body.call_status !== undefined) {
      let cs = body.call_status ? String(body.call_status).toLowerCase() : null;
      if (cs && !PAYMENT_CALL_STATUSES.includes(cs)) {
        return NextResponse.json({ error: "Invalid call status" }, { status: 400 });
      }
      updates.push("call_status = ?");
      values.push(cs);
    }

    if (updates.length) {
      values.push(bidId);
      await conn.execute(
        `UPDATE bids_payment_followup_meta SET ${updates.join(", ")} WHERE bid_id = ?`,
        values,
      );
    }

    const [metaRows] = await conn.execute(
      `SELECT * FROM bids_payment_followup_meta WHERE bid_id = ? LIMIT 1`,
      [bidId],
    );
    const meta = metaRows[0];
    const linkedOrderId = pickGemCrmOrderId(bidRow, meta);
    const neworderRow = linkedOrderId
      ? await fetchNeworderPaymentRow(conn, linkedOrderId)
      : null;

    return NextResponse.json({
      success: true,
      data: buildPayload(bidRow, meta, neworderRow),
    });
  } catch (error) {
    console.error("[gem-crm/support/bids-payment-followups PATCH]", error);
    return NextResponse.json({ error: error.message || "Failed" }, { status: 500 });
  }
}