import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import { ensureBidsPaymentFollowupTables } from "@/lib/gemBidsPaymentFollowup";
import { loadEligibleBidForPaymentFollowup } from "@/lib/gemBidsPaymentFollowupApi";
import { deleteStoredGemPaymentProof } from "@/lib/gemPaymentProofStorage.server";

export async function DELETE(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    const documentId = parseInt(resolved.document_id, 10);
    if (!bidId || !documentId) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureBidsPaymentFollowupTables(conn);

    const bidRow = await loadEligibleBidForPaymentFollowup(conn, bidId, payload);
    if (!bidRow) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const [docs] = await conn.execute(
      `SELECT document_id, file_url FROM bids_payment_followup_documents WHERE document_id = ? AND bid_id = ?`,
      [documentId, bidId],
    );
    if (!docs.length) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    try {
      await deleteStoredGemPaymentProof(docs[0].file_url);
    } catch (storageErr) {
      console.error("[bids-payment-followups documents DELETE] storage:", storageErr);
    }

    await conn.execute(
      `DELETE FROM bids_payment_followup_documents WHERE document_id = ? AND bid_id = ?`,
      [documentId, bidId],
    );

    const [documents] = await conn.execute(
      `SELECT * FROM bids_payment_followup_documents WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );

    return NextResponse.json({ success: true, data: documents });
  } catch (error) {
    console.error("[gem-crm/support/bids-payment-followups documents DELETE]", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete document", success: false },
      { status: 500 },
    );
  }
}