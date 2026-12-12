import { NextResponse } from "next/server";
import { withDbConnection } from "@/lib/db";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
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

async function deleteByIds(conn, table, ids) {
  if (!ids.length) return;
  const placeholders = ids.map(() => "?").join(",");
  await conn.execute(`DELETE FROM \`${table}\` WHERE id IN (${placeholders})`, ids);
}

async function deleteByServiceId(conn, table, serviceId) {
  try {
    await conn.execute(`DELETE FROM \`${table}\` WHERE service_id = ?`, [serviceId]);
  } catch (err) {
    if (err?.code === "ER_NO_SUCH_TABLE") return;
    throw err;
  }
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

    const outcome = await withDbConnection(async (dbConn) => {
      await dbConn.query("SET SESSION innodb_lock_wait_timeout = 5");

      const [rows] = await dbConn.execute(
        `SELECT service_id, UPPER(TRIM(status)) AS status
         FROM service_records WHERE service_id = ? LIMIT 1`,
        [serviceId],
      );
      const rec = rows[0];
      if (!rec) {
        return { ok: false, status: 404, error: "Service record not found" };
      }
      if (rec.status !== "COMPLETED") {
        return {
          ok: false,
          status: 400,
          error: "Only completed service records can have reports removed here.",
        };
      }

      const [srIds] = await dbConn.execute(
        `SELECT id FROM service_reports WHERE service_id = ?`,
        [serviceId],
      );
      const [irIds] = await dbConn.execute(
        `SELECT id FROM installation_reports WHERE service_id = ?`,
        [serviceId],
      );

      await deleteByIds(
        dbConn,
        "service_reports",
        srIds.map((r) => r.id),
      );
      await deleteByIds(
        dbConn,
        "installation_reports",
        irIds.map((r) => r.id),
      );
      await deleteByServiceId(dbConn, "service_report_steps", serviceId);
      await deleteByServiceId(dbConn, "service_quick_reports", serviceId);
      await deleteByServiceId(dbConn, "installation_report_upload_prefill", serviceId);

      return { ok: true };
    });

    if (!outcome?.ok) {
      return NextResponse.json(
        { error: outcome.error, success: false },
        { status: outcome.status },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[completed-service-record/remove-report]", error);
    const lockBusy = error?.code === "ER_LOCK_WAIT_TIMEOUT";
    return NextResponse.json(
      {
        error: lockBusy
          ? "Database is busy. Wait a few seconds and try again."
          : error.message || "Failed to remove report",
        success: false,
      },
      { status: lockBusy ? 503 : 500 },
    );
  }
}
