import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  assertGemSupportApiAccess,
  gemSupportBidScopeForPayload,
  gemSupportL1RowAllowed,
} from "@/lib/gemCrmAuth";
import { parseFormData } from "@/lib/parseForm";
import {
  ensureGemPaymentFollowupsTables,
  getOrCreateMetaId,
  isWonL1Source,
  PAYMENT_FOLLOWUP_SOURCES,
} from "@/lib/gemPaymentFollowups";
import fs from "fs/promises";
import path from "path";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "gem-payment-order-proofs");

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
  return `/uploads/gem-payment-order-proofs/${safeName}`;
}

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

    const conn = await getDbConnection();
    await ensureGemPaymentFollowupsTables(conn);

    const row = await loadSourceRow(conn, sourceType, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!row || !isWonL1Source(sourceType, row.status) || !gemSupportL1RowAllowed(row, l1Scope)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { fields, files } = await parseFormData(req);
    const file = files?.file || files?.document;
    if (!file) return NextResponse.json({ error: "Document file is required" }, { status: 400 });

    const file_url = await saveProofFile(file);
    const document_name = String(
      fields?.document_name || file.originalFilename || "Supporting Document — order proof",
    ).trim();

    const metaId = await getOrCreateMetaId(conn, sourceType, id);

    await conn.execute(
      `INSERT INTO gem_payment_followup_documents (meta_id, document_name, file_url, uploaded_by)
       VALUES (?, ?, ?, ?)`,
      [metaId, document_name, file_url, payload.username || null],
    );

    const [documents] = await conn.execute(
      `SELECT * FROM gem_payment_followup_documents WHERE meta_id = ? ORDER BY created_at DESC`,
      [metaId],
    );

    return NextResponse.json({ success: true, data: documents });
  } catch (error) {
    console.error("[gem-crm/support/payment-followups documents POST]", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload document", success: false },
      { status: 500 },
    );
  }
}