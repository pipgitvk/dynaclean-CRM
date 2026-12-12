import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { getDbConnection } from "@/lib/db";
import { ensureServiceVideoTable } from "@/lib/ensureServiceVideoTable";

const VIDEO_REPORT_STATUSES = new Map([
  ["solved successfully", "Solved Successfully"],
  ["not resolved issue", "Not Resolved Issue"],
  ["visiting still required", "Visiting Still Required"],
]);

function normalizeDate(value) {
  const date = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? date
    : "";
}

export async function POST(request, context) {
  const session = await getSessionPayload();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { service_id: serviceId } = await context.params;
  if (!/^\d+$/.test(String(serviceId || ""))) {
    return NextResponse.json({ message: "Invalid service ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const completedBy = String(body.complaint_completed_by || "").trim();
    const completedDate = normalizeDate(body.date_of_completion);
    const trainingName = String(body.training_attended_name || "").trim();
    const contact = String(body.contact || "").trim();
    const designation = String(body.designation || "").trim();
    const natureOfComplaint = String(body.nature_of_complaint || "").trim();
    const actionTaken = String(body.action_taken || "").trim();
    const statusKey = String(body.status || "").trim().toLowerCase();
    const status = VIDEO_REPORT_STATUSES.get(statusKey);

    if (!completedBy || !completedDate || !natureOfComplaint || !actionTaken || !status) {
      return NextResponse.json(
        { message: "Complete the required report fields before saving." },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    await ensureServiceVideoTable(conn);
    const dbConnection = await conn.getConnection();
    try {
      await dbConnection.beginTransaction();
      const [[service]] = await dbConnection.execute(
        `SELECT service_id FROM service_records WHERE service_id = ? FOR UPDATE`,
        [serviceId],
      );
      if (!service) {
        await dbConnection.rollback();
        return NextResponse.json({ message: "Service not found" }, { status: 404 });
      }

      await dbConnection.execute(
        `INSERT INTO service_video
          (service_id, complaint_completed_by, date_of_completion,
           training_attended_name, contact, designation, nature_of_complaint,
           action_taken, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          serviceId,
          completedBy,
          completedDate,
          trainingName || null,
          contact || null,
          designation || null,
          natureOfComplaint,
          actionTaken,
          status,
          String(session.username || session.name || "").trim() || null,
        ],
      );

      if (statusKey === "solved successfully") {
        const {
          ensureServiceRecordsStatusBeforeCompletedColumn,
          SQL_PRESERVE_STATUS_BEFORE_COMPLETED,
        } = await import("@/lib/serviceRecordStatusBeforeCompleted");
        await ensureServiceRecordsStatusBeforeCompletedColumn(dbConnection);
        await dbConnection.execute(
          `UPDATE service_records SET ${SQL_PRESERVE_STATUS_BEFORE_COMPLETED}, status = 'COMPLETED' WHERE service_id = ?`,
          [serviceId],
        );
      }
      await dbConnection.commit();
    } catch (error) {
      await dbConnection.rollback();
      throw error;
    } finally {
      dbConnection.release();
    }

    return NextResponse.json({ success: true, status });
  } catch (error) {
    console.error("[service-video POST]", error);
    return NextResponse.json({ message: "Could not save video-call report" }, { status: 500 });
  }
}
