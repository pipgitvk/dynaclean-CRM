import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import { parseFormData, pickFormidableFile } from "@/lib/parseForm";
import { GEM_PAYMENT_PROOF_PARSE_OPTIONS } from "@/lib/gemPaymentFollowupDocuments";
import {
  ensureBidsPaymentFollowupTables,
  getOrCreateBidsPaymentFollowupMetaId,
} from "@/lib/gemBidsPaymentFollowup";
import { loadEligibleBidForPaymentFollowup } from "@/lib/gemBidsPaymentFollowupApi";
import {
  isGemPaymentProofCloudinaryEnabled,
  uploadGemPaymentProofToCloudinary,
} from "@/lib/gemPaymentProofStorage.server";

export async function POST(req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) {
      return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureBidsPaymentFollowupTables(conn);

    const bidRow = await loadEligibleBidForPaymentFollowup(conn, bidId, payload);
    if (!bidRow) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (!isGemPaymentProofCloudinaryEnabled()) {
      return NextResponse.json({ error: "Cloudinary is not configured.", success: false }, { status: 500 });
    }

    const { fields, files } = await parseFormData(req, GEM_PAYMENT_PROOF_PARSE_OPTIONS);
    const file = pickFormidableFile(files, "file", "document");
    if (!file) return NextResponse.json({ error: "Document file is required" }, { status: 400 });

    const file_url = await uploadGemPaymentProofToCloudinary(
      file,
      `gem_crm/payment_followups/bids/${bidId}`,
    );
    const document_name = String(
      fields?.document_name || file.originalFilename || "Payment proof",
    ).trim();

    await getOrCreateBidsPaymentFollowupMetaId(conn, bidId);

    await conn.execute(
      `INSERT INTO bids_payment_followup_documents (bid_id, document_name, file_url, uploaded_by)
       VALUES (?, ?, ?, ?)`,
      [bidId, document_name, file_url, payload.username || null],
    );

    const [documents] = await conn.execute(
      `SELECT * FROM bids_payment_followup_documents WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );

    return NextResponse.json({ success: true, data: documents });
  } catch (error) {
    console.error("[gem-crm/support/bids-payment-followups documents POST]", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload document", success: false },
      { status: 500 },
    );
  }
}