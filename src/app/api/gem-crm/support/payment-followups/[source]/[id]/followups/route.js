import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  assertGemSupportApiAccess,
  gemSupportBidScopeForPayload,
  gemSupportL1RowAllowed,
} from "@/lib/gemCrmAuth";
import {
  ensureGemPaymentFollowupsTables,
  getOrCreateMetaId,
  isWonL1Source,
  normalizePaymentFollowupCallType,
  PAYMENT_FOLLOWUP_CALL_TYPES,
  PAYMENT_FOLLOWUP_SOURCES,
} from "@/lib/gemPaymentFollowups";
import {
  parsePartialPaidReceivedFromBody,
  paymentFollowupSnapshotFromMeta,
} from "@/lib/gemPaymentFollowupFollowupSnapshot";
import {
  fetchNeworderPaymentRow,
  gemPaymentKeyFromNeworderStatus,
  neworderPaymentDisplayPayload,
} from "@/lib/gemPaymentFollowupNeworder";
import { pickGemCrmOrderId } from "@/lib/gemCrmOrderId";

async function loadSourceRow(conn, sourceType, id) {
    if (sourceType === "sales") {
    const [rows] = await conn.execute(
      `SELECT id, status, created_by, order_id, gem_order_id FROM gem_sales_l1_links WHERE id = ?`,
      [id],
    );
    return rows[0] || null;
  }
  const [rows] = await conn.execute(
    `SELECT id, status, created_by, order_id, gem_order_id FROM gem_direct_l1_links WHERE id = ?`,
    [id],
  );
  return rows[0] || null;
}

export async function POST(req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const sourceType = String(resolved.source || "").toLowerCase();
    const id = parseInt(resolved.id, 10);
    if (!PAYMENT_FOLLOWUP_SOURCES.includes(sourceType) || !id) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const body = await req.json();
    const note = String(body.note || "").trim();

    const call_type = normalizePaymentFollowupCallType(body.call_type || body.call_status);
    if (!call_type || !PAYMENT_FOLLOWUP_CALL_TYPES.includes(call_type)) {
      return NextResponse.json({ error: "Call type is required (call, WhatsApp, or email)" }, { status: 400 });
    }
    const next_followup_date = body.next_followup_date
      ? String(body.next_followup_date).trim().slice(0, 10)
      : null;
    if (!next_followup_date) {
      return NextResponse.json({ error: "Next follow-up date is required" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureGemPaymentFollowupsTables(conn);

    const row = await loadSourceRow(conn, sourceType, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!row || !isWonL1Source(sourceType, row.status) || !gemSupportL1RowAllowed(row, l1Scope)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const metaId = await getOrCreateMetaId(conn, sourceType, id);
    const [metaRows] = await conn.execute(
      `SELECT * FROM gem_payment_followup_meta WHERE id = ? LIMIT 1`,
      [metaId],
    );
    const meta = metaRows[0] || {};
    const l1OrderId = pickGemCrmOrderId(row, meta);
    if (l1OrderId && !pickGemCrmOrderId(meta)) {
      await conn.execute(
        `UPDATE gem_payment_followup_meta SET order_id = ? WHERE id = ?`,
        [l1OrderId, metaId],
      );
    }

    const neworderRow = l1OrderId ? await fetchNeworderPaymentRow(conn, l1OrderId) : null;
    const orderPay = neworderPaymentDisplayPayload(neworderRow);
    let snap;
    if (orderPay) {
      snap = {
        payment_status: gemPaymentKeyFromNeworderStatus(orderPay.order_payment_status),
        partial_paid_received: orderPay.order_payment_amount,
        payment_remaining: orderPay.order_payment_remaining,
        gem_order_id: l1OrderId,
      };
    } else {
      const received = parsePartialPaidReceivedFromBody(body);
      snap = paymentFollowupSnapshotFromMeta(meta, received, l1OrderId);
    }

    await conn.execute(
      `INSERT INTO gem_payment_followup_followups
        (meta_id, note, call_type, next_followup_date, created_by,
         payment_status, partial_paid_received, payment_remaining, gem_order_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        metaId,
        note,
        call_type,
        next_followup_date,
        payload.username || null,
        snap.payment_status,
        snap.partial_paid_received,
        snap.payment_remaining,
        snap.gem_order_id,
      ],
    );

    await conn.execute(
      `UPDATE gem_payment_followup_meta SET next_followup_date = ? WHERE id = ?`,
      [next_followup_date, metaId],
    );

    const [followups] = await conn.execute(
      `SELECT * FROM gem_payment_followup_followups WHERE meta_id = ? ORDER BY created_at DESC`,
      [metaId],
    );

    return NextResponse.json({ success: true, data: followups });
  } catch (error) {
    console.error("[gem-crm/support/payment-followups followups POST]", error);
    return NextResponse.json({ error: error.message || "Failed" }, { status: 500 });
  }
}