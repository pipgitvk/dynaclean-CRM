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
  PAYMENT_CALL_STATUSES,
  PAYMENT_FOLLOWUP_SOURCES,
} from "@/lib/gemPaymentFollowups";

async function loadSourceRow(conn, sourceType, id) {
  if (sourceType === "sales") {
    const [rows] = await conn.execute(
      `SELECT id, status, created_by FROM gem_sales_l1_links WHERE id = ?`,
      [id],
    );
    return rows[0] || null;
  }
  const [rows] = await conn.execute(
    `SELECT id, status, created_by FROM gem_direct_l1_links WHERE id = ?`,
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
    if (!note) return NextResponse.json({ error: "Follow-up note is required" }, { status: 400 });

    let call_status = body.call_status ? String(body.call_status).toLowerCase() : null;
    if (call_status && !PAYMENT_CALL_STATUSES.includes(call_status)) {
      return NextResponse.json({ error: "Invalid call status" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureGemPaymentFollowupsTables(conn);

    const row = await loadSourceRow(conn, sourceType, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!row || !isWonL1Source(sourceType, row.status) || !gemSupportL1RowAllowed(row, l1Scope)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const metaId = await getOrCreateMetaId(conn, sourceType, id);

    await conn.execute(
      `INSERT INTO gem_payment_followup_followups (meta_id, note, call_status, created_by)
       VALUES (?, ?, ?, ?)`,
      [metaId, note, call_status, payload.username || null],
    );

    if (call_status) {
      await conn.execute(`UPDATE gem_payment_followup_meta SET call_status = ? WHERE id = ?`, [
        call_status,
        metaId,
      ]);
    }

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