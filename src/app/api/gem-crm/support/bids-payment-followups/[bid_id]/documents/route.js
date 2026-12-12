import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import { parseFormData } from "@/lib/parseForm";
import {
  ensureBidsPaymentFollowupTables,
  getOrCreateBidsPaymentFollowupMetaId,
} from "@/lib/gemBidsPaymentFollowup";
import { loadEligibleBidForPaymentFollowup } from "@/lib/gemBidsPaymentFollowupApi";
import fs from "fs/promises";
import path from "path";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "gem-bid-payment-order-proofs");

async function saveProofFile(file) {
  if (!file?.filepath || !file?.originalFilename) {
    throw new Error("File is missing or invalid");
  }
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const safeName = `${Date.now()}-${file.originalFilename.replace(/[^\w.\-]+/g, "_")}`;
  const targetPath = path.join(UPLOAD_DIR, safeName);
  const content = await fs.readFile(file.filepath);
  await fs.writeFile(targetPath, content);
  await fs.unlink(file.filepath).catch(() => {});
  return `/uploads/gem-bid-payment-order-proofs/${safeName}`;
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
    if (!bidId) {
      return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureBidsPaymentFollowupTables(conn);

    const bidRow = await loadEligibleBidForPaymentFollowup(conn, bidId, payload);
    if (!bidRow) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { fields, files } = await parseFormData(req);
    const file = files?.file || files?.document;
    if (!file) return NextResponse.json({ error: "Document file is required" }, { status: 400 });

    const file_url = await saveProofFile(file);
    const document_name = String(
      fields?.document_name || file.originalFilename || "Supporting Document — order proof",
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