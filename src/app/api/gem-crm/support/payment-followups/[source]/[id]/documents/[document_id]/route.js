import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import {
  assertGemSupportApiAccess,
  gemSupportBidScopeForPayload,
  gemSupportL1RowAllowed,
} from "@/lib/gemCrmAuth";
import {
  ensureGemPaymentFollowupsTables,
  getOrCreateMetaId,
  isWonL1Source,
  PAYMENT_FOLLOWUP_SOURCES,
} from "@/lib/gemPaymentFollowups";
import { deleteStoredGemPaymentProof } from "@/lib/gemPaymentProofStorage.server";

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

export async function DELETE(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const sourceType = String(resolved.source || "").toLowerCase();
    const id = parseInt(resolved.id, 10);
    const documentId = parseInt(resolved.document_id, 10);
    if (!PAYMENT_FOLLOWUP_SOURCES.includes(sourceType) || !id || !documentId) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureGemPaymentFollowupsTables(conn);

    const row = await loadSourceRow(conn, sourceType, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!row || !isWonL1Source(sourceType, row.status) || !gemSupportL1RowAllowed(row, l1Scope)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const metaId = await getOrCreateMetaId(conn, sourceType, id);

    const [docs] = await conn.execute(
      `SELECT document_id, file_url FROM gem_payment_followup_documents WHERE document_id = ? AND meta_id = ?`,
      [documentId, metaId],
    );
    if (!docs.length) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    try {
      await deleteStoredGemPaymentProof(docs[0].file_url);
    } catch (storageErr) {
      console.error("[payment-followups documents DELETE] storage:", storageErr);
    }

    await conn.execute(
      `DELETE FROM gem_payment_followup_documents WHERE document_id = ? AND meta_id = ?`,
      [documentId, metaId],
    );

    const [documents] = await conn.execute(
      `SELECT * FROM gem_payment_followup_documents WHERE meta_id = ? ORDER BY created_at DESC`,
      [metaId],
    );

    return NextResponse.json({ success: true, data: documents });
  } catch (error) {
    console.error("[gem-crm/support/payment-followups documents DELETE]", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete document", success: false },
      { status: 500 },
    );
  }
}