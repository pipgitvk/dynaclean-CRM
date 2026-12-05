import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { lookupAttendanceEmployeeIds } from "@/lib/ensureAttendanceLogsEmployeeColumns";
import { getMainSessionPayload } from "@/lib/auth";
import {
  canManageAttendanceRules,
  resolveRoleForAttendanceAdmin,
} from "@/lib/adminAttendanceRulesAuth";
import { ensureAttendanceRegularizationCreatedByColumn } from "@/lib/ensureAttendanceRegularizationCreatedBy";
import {
  hasAccountantHrSummaryAccess,
  isAccountantRole,
} from "@/lib/accountantHrSummaryAccess";

/**
 * List all attendance regularization requests (admin / HR).
 */
export async function GET() {
  try {
    const payload = await getMainSessionPayload();
    if (!payload?.username) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }
    const role = await resolveRoleForAttendanceAdmin(payload);
    const accountantReadAccess =
      isAccountantRole(role) &&
      (await hasAccountantHrSummaryAccess(payload.username, role));
    if (!canManageAttendanceRules(role) && !accountantReadAccess) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const conn = await getDbConnection();

    try {
      await conn.execute(
        `ALTER TABLE attendance_regularization_requests
         ADD COLUMN acknowledged_at DATETIME NULL,
         ADD COLUMN acknowledged_by VARCHAR(255) NULL`
      );
    } catch (e) {
      if (!String(e.message).includes("Duplicate column name")) throw e;
    }
    await ensureAttendanceRegularizationCreatedByColumn(conn);

    const [rows] = await conn.execute(
      `SELECT *
       FROM attendance_regularization_requests
       ORDER BY created_at DESC
       LIMIT 2000`
    );

    return NextResponse.json({ success: true, requests: rows });
  } catch (error) {
    console.error("admin attendance-regularization GET:", error);
    return NextResponse.json(
      { success: false, message: error.message || "Server error" },
      { status: 500 }
    );
  }
}

/**
 * Approve or reject a regularization request (superadmin / HR only).
 * Body: { id, action: "approve" | "reject", reviewer_comment? }
 */
export async function PATCH(request) {
  try {
    const payload = await getMainSessionPayload();
    if (!payload?.username) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }
    const role = await resolveRoleForAttendanceAdmin(payload);
    if (!canManageAttendanceRules(role)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { id, action, reviewer_comment, acknowledgement_remark } = body;

    if (!id || !["approve", "reject", "revert", "acknowledge"].includes(action)) {
      return NextResponse.json(
        { success: false, message: "id and action (approve|reject|revert|acknowledge) are required" },
        { status: 400 }
      );
    }

    console.log(`[Attendance Regularization] Action: ${action}, ID: ${id}, Remark: "${acknowledgement_remark}"`);


    const conn = await getDbConnection();
    try {
      await conn.execute(
        `ALTER TABLE attendance_regularization_requests
         ADD COLUMN acknowledged_at DATETIME NULL,
         ADD COLUMN acknowledged_by VARCHAR(255) NULL`
      );
    } catch (e) {
      if (!String(e.message).includes("Duplicate column name")) throw e;
    }
    try {
      await conn.execute(
        `ALTER TABLE attendance_regularization_requests
         ADD COLUMN acknowledgement_remark longtext DEFAULT NULL`
      );
    } catch (e) {
      if (!String(e.message).includes("Duplicate column name")) throw e;
    }

    const [reqRows] = await conn.execute(
      `SELECT * FROM attendance_regularization_requests WHERE id = ? LIMIT 1`,
      [id]
    );
    if (reqRows.length === 0) {
      return NextResponse.json({ success: false, message: "Request not found" }, { status: 404 });
    }

    const reqRow = reqRows[0];

    // Handle acknowledge action - status stays the same, only acknowledged_at/by set
    if (action === "acknowledge") {
      if (reqRow.acknowledged_at) {
        return NextResponse.json(
          { success: false, message: "This request is already acknowledged." },
          { status: 409 }
        );
      }
      await conn.execute(
        `UPDATE attendance_regularization_requests SET
          acknowledged_at = NOW(),
          acknowledged_by = ?,
          acknowledgement_remark = ?
         WHERE id = ?`,
        [payload.username, acknowledgement_remark || null, id]
      );
      return NextResponse.json({ success: true, message: "Request acknowledged." });
    }
    
    // Handle revert action
    if (action === "revert") {
      // Allow reverting acknowledged requests OR approved/rejected requests
      if (!["approved", "rejected"].includes(reqRow.status) && !reqRow.acknowledged_at) {
        return NextResponse.json(
          { success: false, message: "Only approved, rejected, or acknowledged requests can be reverted." },
          { status: 409 }
        );
      }

      // If it was approved, undo the attendance_logs change by restoring original times
      if (reqRow.status === "approved") {
        const [logRows] = await conn.execute(
          `SELECT * FROM attendance_logs WHERE username = ? AND date = ? LIMIT 1`,
          [reqRow.username, reqRow.log_date]
        );

        if (logRows.length > 0) {
          const hadOriginalData =
            reqRow.original_checkin_time != null ||
            reqRow.original_checkout_time != null;

          if (!hadOriginalData) {
            await conn.execute(
              `DELETE FROM attendance_logs WHERE username = ? AND date = ?`,
              [reqRow.username, reqRow.log_date]
            );
          } else {
            await conn.execute(
              `UPDATE attendance_logs SET
                checkin_time = ?,
                checkout_time = ?,
                break_morning_start = ?,
                break_morning_end = ?,
                break_lunch_start = ?,
                break_lunch_end = ?,
                break_evening_start = ?,
                break_evening_end = ?
               WHERE username = ? AND date = ?`,
              [
                reqRow.original_checkin_time ?? null,
                reqRow.original_checkout_time ?? null,
                reqRow.original_break_morning_start ?? null,
                reqRow.original_break_morning_end ?? null,
                reqRow.original_break_lunch_start ?? null,
                reqRow.original_break_lunch_end ?? null,
                reqRow.original_break_evening_start ?? null,
                reqRow.original_break_evening_end ?? null,
                reqRow.username,
                reqRow.log_date,
              ]
            );
          }
        }
      }

      // Reset everything back to pending - clear acknowledgement and review fields
      await conn.execute(
        `UPDATE attendance_regularization_requests SET
          status = 'pending',
          reviewed_by = NULL,
          reviewed_at = NULL,
          reviewer_comment = NULL,
          acknowledged_at = NULL,
          acknowledged_by = NULL,
          acknowledgement_remark = NULL
         WHERE id = ?`,
        [id]
      );

      return NextResponse.json({ success: true, message: "Request reverted to pending." });
    }
    
    if (reqRow.status !== "pending") {
      return NextResponse.json(
        { success: false, message: "This request is no longer pending." },
        { status: 409 }
      );
    }

    const comment =
      (acknowledgement_remark || reviewer_comment) && String(acknowledgement_remark || reviewer_comment).trim()
        ? String(acknowledgement_remark || reviewer_comment).trim()
        : null;

    if (action === "reject") {
      await conn.execute(
        `UPDATE attendance_regularization_requests SET
          status = 'rejected',
          reviewed_by = ?,
          reviewed_at = NOW(),
          reviewer_comment = ?,
          acknowledgement_remark = ?
         WHERE id = ?`,
        [payload.username, comment, acknowledgement_remark || null, id]
      );
      return NextResponse.json({ success: true, message: "Request rejected." });
    }

    await conn.execute(
      `UPDATE attendance_regularization_requests SET
        status = 'approved',
        reviewed_by = ?,
        reviewed_at = NOW(),
        reviewer_comment = ?,
        acknowledgement_remark = ?
       WHERE id = ?`,
      [payload.username, comment, acknowledgement_remark || null, id]
    );

    console.log(`[Attendance] Approval saved for ID ${id}: status='approved', remark="${acknowledgement_remark || 'null'}"`);

    // Log before updating attendance logs
    console.log(`[Attendance] Now updating attendance logs for request ID ${id}...`);

    // THEN: Update attendance logs (optional, doesn't affect remark)
    try {
      const [logRows] = await conn.execute(
        `SELECT * FROM attendance_logs WHERE username = ? AND date = ? LIMIT 1`,
        [reqRow.username, reqRow.log_date]
      );

    let checkoutLat = logRows[0]?.checkout_latitude;
    let checkoutLon = logRows[0]?.checkout_longitude;
    let checkoutAddr = logRows[0]?.checkout_address;
    let checkinLat = logRows[0]?.checkin_latitude;
    let checkinLon = logRows[0]?.checkin_longitude;
    let checkinAddr = logRows[0]?.checkin_address;

    if (reqRow.proposed_checkout_time && (checkoutLat == null || checkoutLon == null)) {
      checkoutLat = checkoutLat ?? 0;
      checkoutLon = checkoutLon ?? 0;
      checkoutAddr = checkoutAddr || "Admin-approved regularization";
    }
    if (reqRow.proposed_checkin_time && (checkinLat == null || checkinLon == null)) {
      checkinLat = checkinLat ?? 0;
      checkinLon = checkinLon ?? 0;
      checkinAddr = checkinAddr || "Admin-approved regularization";
    }

    if (logRows.length === 0) {
      const ids = await lookupAttendanceEmployeeIds(conn, reqRow.username);
      await conn.execute(
        `INSERT INTO attendance_logs (
          username, employee_id, machine_code, date,
          checkin_time, checkout_time,
          break_morning_start, break_morning_end,
          break_lunch_start, break_lunch_end,
          break_evening_start, break_evening_end,
          checkin_latitude, checkin_longitude, checkin_address,
          checkout_latitude, checkout_longitude, checkout_address
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          reqRow.username,
          ids.employee_id,
          ids.machine_code,
          reqRow.log_date,
          reqRow.proposed_checkin_time,
          reqRow.proposed_checkout_time,
          reqRow.proposed_break_morning_start,
          reqRow.proposed_break_morning_end,
          reqRow.proposed_break_lunch_start,
          reqRow.proposed_break_lunch_end,
          reqRow.proposed_break_evening_start,
          reqRow.proposed_break_evening_end,
          checkinLat ?? null,
          checkinLon ?? null,
          checkinAddr ?? null,
          checkoutLat ?? null,
          checkoutLon ?? null,
          checkoutAddr ?? null,
        ]
      );
    } else {
      await conn.execute(
        `UPDATE attendance_logs SET
          checkin_time = ?,
          checkout_time = ?,
          break_morning_start = ?,
          break_morning_end = ?,
          break_lunch_start = ?,
          break_lunch_end = ?,
          break_evening_start = ?,
          break_evening_end = ?,
          checkout_latitude = ?,
          checkout_longitude = ?,
          checkout_address = ?
         WHERE username = ? AND date = ?`,
        [
          reqRow.proposed_checkin_time,
          reqRow.proposed_checkout_time,
          reqRow.proposed_break_morning_start,
          reqRow.proposed_break_morning_end,
          reqRow.proposed_break_lunch_start,
          reqRow.proposed_break_lunch_end,
          reqRow.proposed_break_evening_start,
          reqRow.proposed_break_evening_end,
          checkoutLat,
          checkoutLon,
          checkoutAddr,
          reqRow.username,
          reqRow.log_date,
        ]
      );
    }
    } catch (err) {
      console.error(`[Attendance] Error updating attendance_logs for ID ${id}:`, err.message);
      // Don't throw - approval already saved above
    }

    console.log(`[Attendance] Request ID ${id} approved with remark: "${acknowledgement_remark || 'none'}"`);
    return NextResponse.json({ success: true, message: "Attendance updated and request approved." });
  } catch (error) {
    console.error("admin attendance-regularization PATCH:", error);
    return NextResponse.json(
      { success: false, message: error.message || "Server error" },
      { status: 500 }
    );
  }
}
