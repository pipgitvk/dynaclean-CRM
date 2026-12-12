import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { ensureServiceQuickReportsTable } from "@/lib/ensureServiceQuickReportsTable";
import { syncInstallationOrderStatusFromServiceReports } from "@/lib/syncInstalledOrdersFromServiceReports";
import { isSuperAdminRole, normalizeRoleKey } from "@/lib/roleKeyUtils";

const PRIVILEGED_REMOVE_ROLES = new Set([
  "SUPERADMIN",
  "ADMIN",
  "DIRECTOR",
  "SERVICE HEAD",
]);

function canRemoveCompletedReport(role) {
  const key = normalizeRoleKey(role);
  return PRIVILEGED_REMOVE_ROLES.has(key) || isSuperAdminRole(role);
}

export async function POST(req) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!canRemoveCompletedReport(auth.payload.role ?? auth.payload.userRole)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const serviceId = String(body.service_id || "").trim();
    if (!serviceId) {
      return NextResponse.json({ error: "service_id is required" }, { status: 400 });
    }

    const conn = await getDbConnection();
    const [rows] = await conn.execute(
      `SELECT service_id, serial_number, UPPER(TRIM(status)) AS status
       FROM service_records WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    const rec = rows[0];
    if (!rec) {
      return NextResponse.json({ error: "Service record not found" }, { status: 404 });
    }
    if (rec.status !== "COMPLETED") {
      return NextResponse.json(
        { error: "Only completed service records can have reports removed here." },
        { status: 400 },
      );
    }

    await ensureServiceQuickReportsTable();

    await conn.beginTransaction();
    try {
      await conn.execute(`DELETE FROM service_reports WHERE service_id = ?`, [serviceId]);
      await conn.execute(`DELETE FROM installation_reports WHERE service_id = ?`, [serviceId]);
      await conn.execute(`DELETE FROM service_report_steps WHERE service_id = ?`, [serviceId]);
      await conn.execute(`DELETE FROM service_quick_reports WHERE service_id = ?`, [serviceId]);
      await syncInstallationOrderStatusFromServiceReports(conn);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[completed-service-record/remove-report]", error);
    return NextResponse.json(
      { error: error.message || "Failed to remove report", success: false },
      { status: 500 },
    );
  }
}