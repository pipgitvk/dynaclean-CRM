// /api/attendance/checkin/route.js
import { getDbConnection } from "@/lib/db";
import { lookupAttendanceEmployeeIds } from "@/lib/ensureAttendanceLogsEmployeeColumns";
import { upsertAttendanceCheckin } from "@/lib/ensureAttendanceLogsUniqueUserDate";
import { getISTDateString, getISTDateTimeString } from "@/lib/istDateTime";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  CRM_APP_CHECKIN_DISABLED,
  crmAppCheckinForbiddenJson,
} from "@/lib/crmAppCheckin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function noStoreJson(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

export async function POST() {
  try {
    if (CRM_APP_CHECKIN_DISABLED) {
      return noStoreJson(crmAppCheckinForbiddenJson(), 403);
    }
    console.log("🔥 CHECKIN API HIT");
    console.log("🔥 Request time:", new Date().toISOString());

    const cookieStore = await cookies();
    const username = cookieStore.get("username")?.value;

    console.log("🔥 Username from cookie:", username);

    if (!username) {
      return noStoreJson(
        {
          success: false,
          error: "Not logged in",
          debug: "username cookie missing",
        },
        401
      );
    }

    const conn = await getDbConnection();

    const [dbInfoRows] = await conn.query(`
      SELECT 
        DATABASE() AS db,
        @@hostname AS host,
        @@server_id AS serverId,
        NOW() AS nowTime,
        CURDATE() AS today
    `);

    const dbInfo = dbInfoRows[0];

    console.log("🔥 DB INFO:", dbInfo);

    const today = getISTDateString();
    const checkinTime = getISTDateTimeString();

    console.log("🔥 IST today:", today);
    console.log("🔥 IST checkinTime:", checkinTime);

    const ids = await lookupAttendanceEmployeeIds(conn, username);
    const checkinResult = await upsertAttendanceCheckin(conn, {
      username,
      dateYmd: today,
      checkinTime,
      employeeId: ids.employee_id,
      machineCode: ids.machine_code,
    });

    const [verifyRows] = await conn.execute(
      `SELECT id, username, date, checkin_time, created_at
       FROM attendance_logs
       WHERE username = ? AND date = ?
       ORDER BY id DESC
       LIMIT 1`,
      [username, today]
    );

    console.log("🔥 CHECKIN RESULT:", checkinResult);
    console.log("🔥 Inserted/updated row verify:", verifyRows[0] || null);

    if (checkinResult.alreadyCheckedIn) {
      return noStoreJson({
        success: true,
        alreadyCheckedIn: true,
        message: "Already checked in",
        dbInfo,
        today,
        existingRow: verifyRows[0] || null,
      });
    }

    return noStoreJson({
      success: true,
      action: checkinResult.updated ? "update" : "insert",
      dbInfo,
      today,
      checkinTime,
      insertedRow: verifyRows[0] || null,
    });
  } catch (error) {
    console.error("❌ CHECKIN API ERROR:", error);

    return noStoreJson(
      {
        success: false,
        error: error.message,
        code: error.code || null,
        sqlMessage: error.sqlMessage || null,
      },
      500
    );
  }
}