import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { ensureServiceQuickReportsTable } from "@/lib/ensureServiceQuickReportsTable";
import { ensureInstallationReportPrefillTables } from "@/lib/ensureInstallationReportPrefillTables";

export const dynamic = "force-dynamic";

/** `upload` | `manual` | null (no report yet) */
export async function GET(req) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const serviceId = String(
      new URL(req.url).searchParams.get("service_id") || "",
    ).trim();
    if (!serviceId) {
      return NextResponse.json({ error: "service_id is required" }, { status: 400 });
    }

    const conn = await getDbConnection();
    const [recRows] = await conn.execute(
      `SELECT service_id FROM service_records WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    if (!recRows[0]) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await ensureServiceQuickReportsTable();
    await ensureInstallationReportPrefillTables(conn);

    const [quickRows] = await conn.execute(
      `SELECT report_file_url FROM service_quick_reports WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    const quick = quickRows[0] || null;
    const quickFile = String(quick?.report_file_url || "").trim();

    const [uploadPrefillRows] = await conn.execute(
      `SELECT service_id FROM installation_report_upload_prefill WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    const hasUploadPrefill = uploadPrefillRows.length > 0;

    const [instRows] = await conn.execute(
      `SELECT id FROM installation_reports WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    const [reportRows] = await conn.execute(
      `SELECT id FROM service_reports WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    const hasSavedReport = instRows.length > 0 || reportRows.length > 0;

    let kind = null;
    if (quickFile || hasUploadPrefill || (quick && !hasSavedReport)) {
      kind = "upload";
    } else if (hasSavedReport) {
      kind = "manual";
    }

    return NextResponse.json({
      success: true,
      kind,
      hasReport: Boolean(hasSavedReport || quickFile || hasUploadPrefill),
    });
  } catch (error) {
    console.error("[completed-service-record/report-kind]", error);
    return NextResponse.json(
      { error: error.message || "Failed to detect report kind", success: false },
      { status: 500 },
    );
  }
}