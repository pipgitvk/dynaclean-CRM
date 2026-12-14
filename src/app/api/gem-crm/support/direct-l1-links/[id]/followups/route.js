import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  assertGemSupportApiAccess,
  gemSupportBidScopeForPayload,
  gemSupportL1RowAllowed,
} from "@/lib/gemCrmAuth";
import {
  DIRECT_L1_CALL_STATUSES,
  DIRECT_L1_STATUSES,
  ensureGemDirectL1LinksTables,
} from "@/lib/gemDirectL1Links";
import {
  normalizeGemCrmOrderIdInput,
  pickGemCrmOrderId,
  pushGemCrmOrderIdSql,
} from "@/lib/gemCrmOrderId";
import { ensureNeworderOrderExists } from "@/lib/gemPaymentFollowupNeworder";

export async function POST(req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const id = parseInt(resolved.id, 10);
    if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const body = await req.json();
    const note = String(body.note || "").trim();
    if (!note) return NextResponse.json({ error: "Follow-up note is required" }, { status: 400 });

    let call_status = body.call_status ? String(body.call_status).toLowerCase() : null;
    if (call_status && !DIRECT_L1_CALL_STATUSES.includes(call_status)) call_status = null;

    let status = body.status ? String(body.status).toLowerCase() : null;
    if (status && !DIRECT_L1_STATUSES.includes(status)) status = null;

    const conn = await getDbConnection();
    await ensureGemDirectL1LinksTables(conn);

    const [exists] = await conn.execute(
      `SELECT id, created_by, order_id, gem_order_id FROM gem_direct_l1_links WHERE id = ?`,
      [id],
    );
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!exists.length || !gemSupportL1RowAllowed(exists[0], l1Scope)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await conn.execute(
      `INSERT INTO gem_direct_l1_followups (direct_l1_row_id, note, call_status, created_by)
       VALUES (?, ?, ?, ?)`,
      [id, note, call_status, payload.username || null],
    );

    const updates = ["last_followup_note = ?"];
    const updateParams = [note];
    if (call_status) {
      updates.push("call_status = ?");
      updateParams.push(call_status);
    }
    if (status) {
      updates.push("status = ?");
      updateParams.push(status);
    }
    if (status === "won") {
      const orderFromBody = normalizeGemCrmOrderIdInput(body);
      const orderExisting = pickGemCrmOrderId(exists[0]);
      const orderId = orderFromBody || orderExisting;
      if (!orderId) {
        return NextResponse.json(
          { error: "Order ID is required when status is Won", success: false },
          { status: 400 },
        );
      }
      const orderCheck = await ensureNeworderOrderExists(conn, orderId);
      if (!orderCheck.ok) {
        return NextResponse.json({ error: orderCheck.error, success: false }, { status: 400 });
      }
      if (orderFromBody) {
        pushGemCrmOrderIdSql(updates, updateParams, orderFromBody);
      }
    }
    updateParams.push(id);
    await conn.execute(`UPDATE gem_direct_l1_links SET ${updates.join(", ")} WHERE id = ?`, updateParams);

    const [followups] = await conn.execute(
      `SELECT * FROM gem_direct_l1_followups WHERE direct_l1_row_id = ? ORDER BY created_at DESC`,
      [id],
    );

    return NextResponse.json({ success: true, data: followups });
  } catch (error) {
    console.error("[gem-crm/support/direct-l1-links followups POST]", error);
    return NextResponse.json(
      { error: error.message || "Failed to add follow-up", success: false },
      { status: 500 },
    );
  }
}