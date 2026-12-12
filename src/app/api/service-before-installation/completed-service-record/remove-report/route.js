import { NextResponse } from "next/server";
import { withDbConnection } from "@/lib/db";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { isSuperAdminRole, normalizeRoleKey } from "@/lib/roleKeyUtils";
import {
  ensureServiceRecordsStatusBeforeCompletedColumn,
  resolveStatusAfterCompletedReportRemoved,
} from "@/lib/serviceRecordStatusBeforeCompleted";
import { reopenInstallationOrderStatusForSerial } from "@/lib/syncInstalledOrdersFromServiceReports";
import { invalidateOpenInstallationListCaches } from "@/lib/serviceBeforeInstallationQueries";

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
      await ensureServiceRecordsStatusBeforeCompletedColumn(dbConn);

      const [rows] = await dbConn.execute(
        `SELECT service_id, status, service_type, serial_number, planned_date, status_before_completed
         FROM service_records WHERE service_id = ? LIMIT 1`,
        [serviceId],
      );
      const rec = rows[0];
      if (!rec) {
        return { ok: false, status: 404, error: "Service record not found" };
      }
      if (String(rec.status || "").trim().toUpperCase() !== "COMPLETED") {
        return {
          ok: false,
          status: 400,
          error: "Only completed service records can have reports removed here.",
        };
      }

      const nextStatus = resolveStatusAfterCompletedReportRemoved(rec);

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

      const [updateResult] = await dbConn.execute(
        `UPDATE service_records SET
          status = ?,
          status_before_completed = NULL,
          completed_date = NULL,
          completion_remark = NULL,
          installation_report = NULL,
          installation_outcome = NULL,
          final_report_path = NULL,
          report_path = NULL,
          pdf_path = NULL
         WHERE service_id = ?`,
        [nextStatus, serviceId],
      );

      if (!updateResult?.affectedRows) {
        return { ok: false, status: 500, error: "service_records status was not updated" };
      }

      try {
        await dbConn.execute(
          `UPDATE installation_report_by_video
           SET installation_outcome = NULL
           WHERE service_id = ?`,
          [serviceId],
        );
      } catch (e) {
        if (e?.code !== "ER_NO_SUCH_TABLE") throw e;
      }

      const serial = String(rec.serial_number || "").trim();
      const isInstallation =
        String(rec.service_type || "").trim().toUpperCase() === "INSTALLATION";
      if (isInstallation) {
        try {
          await reopenInstallationOrderStatusForSerial(dbConn, serial, {
            serviceId,
          });
        } catch (syncErr) {
          console.warn("[remove-report] order reopen skipped:", syncErr?.message || syncErr);
        }
      }

      return {
        ok: true,
        nextStatus,
        serviceId: Number(serviceId),
        serviceRecordUpdated: true,
      };
    });

    if (!outcome?.ok) {
      return NextResponse.json(
        { error: outcome.error, success: false },
        { status: outcome.status },
      );
    }

    invalidateOpenInstallationListCaches();

    return NextResponse.json({
      success: true,
      status: outcome.nextStatus,
      service_id: outcome.serviceId,
      service_record_updated: outcome.serviceRecordUpdated === true,
    });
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
