import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";
import { parseFormData } from "@/lib/parseForm";
import { ensureGemDirectL1LinksTables } from "@/lib/gemDirectL1Links";
import fs from "fs/promises";
import path from "path";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "direct-l1-proofs");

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
  return `/uploads/direct-l1-proofs/${safeName}`;
}

export async function GET(_req, { params }) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isSuperAdminRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden — SUPERADMIN only" }, { status: 403 });
    }

    const resolved = await params;
    const id = parseInt(resolved.id, 10);
    const conn = await getDbConnection();
    await ensureGemDirectL1LinksTables(conn);

    const [documents] = await conn.execute(
      `SELECT * FROM gem_direct_l1_documents WHERE direct_l1_row_id = ? ORDER BY created_at DESC`,
      [id],
    );
    return NextResponse.json({ success: true, data: documents });
  } catch (error) {
    console.error("[gem-crm/support/direct-l1-links documents GET]", error);
    return NextResponse.json({ error: error.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req, { params }) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isSuperAdminRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden — SUPERADMIN only" }, { status: 403 });
    }

    const resolved = await params;
    const id = parseInt(resolved.id, 10);
    if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const conn = await getDbConnection();
    await ensureGemDirectL1LinksTables(conn);
    const [exists] = await conn.execute(`SELECT id FROM gem_direct_l1_links WHERE id = ?`, [id]);
    if (!exists.length) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { fields, files } = await parseFormData(req);
    const file = files?.file || files?.document;
    if (!file) return NextResponse.json({ error: "Document file is required" }, { status: 400 });

    const file_url = await saveProofFile(file);
    const document_name = String(
      fields?.document_name || file.originalFilename || "Bid submission proof",
    ).trim();

    await conn.execute(
      `INSERT INTO gem_direct_l1_documents (direct_l1_row_id, document_name, file_url, uploaded_by)
       VALUES (?, ?, ?, ?)`,
      [id, document_name, file_url, payload.username || null],
    );

    const [documents] = await conn.execute(
      `SELECT * FROM gem_direct_l1_documents WHERE direct_l1_row_id = ? ORDER BY created_at DESC`,
      [id],
    );

    return NextResponse.json({ success: true, data: documents });
  } catch (error) {
    console.error("[gem-crm/support/direct-l1-links documents POST]", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload document", success: false },
      { status: 500 },
    );
  }
}