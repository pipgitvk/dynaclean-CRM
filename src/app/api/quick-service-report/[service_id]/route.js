import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { getDbConnection } from "@/lib/db";
import { ensureServiceQuickReportsTable } from "@/lib/ensureServiceQuickReportsTable";
import { ensureServiceReportStepsTable } from "@/lib/ensureServiceReportStepsTable";
import {
  isServiceQuickReportCloudinaryEnabled,
  uploadQuickReportFile,
} from "@/lib/uploadQuickReportFile";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_REPORT_BYTES = 25 * 1024 * 1024;
const REPORT_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"]);

function reportExtension(file) {
  const fromName = String(file?.name || "").match(/\.[a-z0-9]+$/i)?.[0]?.toLowerCase();
  if (fromName && REPORT_EXT.has(fromName)) return fromName;
  const mime = String(file?.type || "").toLowerCase();
  if (mime === "application/pdf") return ".pdf";
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime === "image/gif") return ".gif";
  if (mime === "image/bmp") return ".bmp";
  return null;
}

function normalizeDate(value) {
  const date = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? date
    : "";
}

export async function GET(_request, context) {
  const session = await getSessionPayload();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { service_id: serviceId } = await context.params;
  if (!/^\d+$/.test(String(serviceId || ""))) {
    return NextResponse.json({ message: "Invalid service ID" }, { status: 400 });
  }

  try {
    await ensureServiceQuickReportsTable();
    const conn = await getDbConnection();
    const [[service]] = await conn.execute(
      `SELECT service_id, status, complaint_summary, serial_number, service_type,
              completed_date, reg_date
       FROM service_records WHERE service_id = ?`,
      [serviceId],
    );
    if (!service) {
      return NextResponse.json({ message: "Service not found" }, { status: 404 });
    }

    const [[quickReport]] = await conn.execute(
      `SELECT * FROM service_quick_reports WHERE service_id = ?`,
      [serviceId],
    );

    const [[steps]] = await conn.execute(
      `SELECT video_360, video_problem, video_damaged, video_completion
       FROM service_report_steps WHERE service_id = ?`,
      [serviceId],
    );

    return NextResponse.json({
      success: true,
      service,
      quickReport: quickReport || null,
      steps: steps || null,
    });
  } catch (error) {
    console.error("[quick-service-report GET]", error);
    return NextResponse.json({ message: "Failed to load report" }, { status: 500 });
  }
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
    await ensureServiceQuickReportsTable();
    const conn = await getDbConnection();

    const [[service]] = await conn.execute(
      `SELECT service_id FROM service_records WHERE service_id = ?`,
      [serviceId],
    );
    if (!service) {
      return NextResponse.json({ message: "Service not found" }, { status: 404 });
    }

    const formData = await request.formData();
    const submitDate = normalizeDate(formData.get("submit_date"));
    const completionDate = normalizeDate(formData.get("completion_date"));
    const stepVideosJson = String(formData.get("step_videos_json") || "{}").trim();
    const spareReplaced = String(formData.get("spare_replaced") || "").trim().toLowerCase();
    const sparePartsJson = String(formData.get("spare_parts_json") || "[]").trim();
    const remark = String(formData.get("remark") || "").trim().slice(0, 5000);
    const completedBy = String(
      formData.get("completed_by") || formData.get("service_engineer") || "",
    )
      .trim()
      .slice(0, 255);

    if (!completionDate) {
      return NextResponse.json(
        { message: "Completion date is required." },
        { status: 400 },
      );
    }

    if (completedBy) {
      const [[activeEngineer]] = await conn.execute(
        `SELECT username FROM rep_list
         WHERE username = ? AND status = 1 AND TRIM(userRole) = 'SERVICE ENGINEER'
         LIMIT 1`,
        [completedBy],
      );
      if (!activeEngineer) {
        return NextResponse.json(
          { message: "Select an active service engineer." },
          { status: 400 },
        );
      }
    }

    let reportFileUrl = String(formData.get("existing_report_file_url") || "").trim();
    const reportFile = formData.get("report_file");
    if (reportFile && typeof reportFile !== "string" && reportFile.size > 0) {
      const ext = reportExtension(reportFile);
      if (!ext) {
        return NextResponse.json(
          { message: "Upload a PDF or image (jpg, jpeg, png, webp, gif, bmp)." },
          { status: 400 },
        );
      }
      if (reportFile.size > MAX_REPORT_BYTES) {
        return NextResponse.json(
          { message: "File is too large. Maximum size is 25 MB." },
          { status: 400 },
        );
      }
      if (!isServiceQuickReportCloudinaryEnabled()) {
        return NextResponse.json(
          { message: "Cloudinary is not configured." },
          { status: 500 },
        );
      }
      const buffer = Buffer.from(await reportFile.arrayBuffer());
      reportFileUrl = await uploadQuickReportFile(buffer, serviceId, "report");
    }

    // Parse and validate step videos JSON
    let stepVideos = {};
    try {
      stepVideos = JSON.parse(stepVideosJson || "{}");
    } catch {
      stepVideos = {};
    }

    // Parse spare parts JSON
    let spareParts = [];
    try {
      spareParts = JSON.parse(sparePartsJson || "[]");
    } catch {
      spareParts = [];
    }

    // Ensure service_report_steps table exists before transaction
    await ensureServiceReportStepsTable();

    const dbConnection = await conn.getConnection();
    try {
      await dbConnection.beginTransaction();

      // Upsert into service_quick_reports
      await dbConnection.execute(
        `INSERT INTO service_quick_reports
           (service_id, submit_date, completion_date, step_videos_json,
            spare_replaced, spare_parts_json, report_file_url, remark,
            service_engineer, completed_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           submit_date = VALUES(submit_date),
           completion_date = VALUES(completion_date),
           step_videos_json = VALUES(step_videos_json),
           spare_replaced = VALUES(spare_replaced),
           spare_parts_json = VALUES(spare_parts_json),
           report_file_url = VALUES(report_file_url),
           remark = VALUES(remark),
           service_engineer = VALUES(service_engineer),
           completed_by = VALUES(completed_by)`,
        [
          serviceId,
          submitDate || null,
          completionDate,
          stepVideosJson || null,
          spareReplaced === "yes" ? "yes" : spareReplaced === "no" ? "no" : null,
          sparePartsJson || null,
          reportFileUrl || null,
          remark || null,
          completedBy || null,
          completedBy || null,
        ],
      );

      // Save step videos to service_report_steps table (reuse existing columns)
      const videoColumns = {
        video_360: stepVideos.video_360 || null,
        video_problem: stepVideos.video_problem || null,
        video_damaged: stepVideos.video_damaged || null,
        video_completion: stepVideos.video_completion || null,
      };
      const videoCols = Object.keys(videoColumns);
      const videoVals = videoCols.map((c) => videoColumns[c]);
      const placeholders = videoCols.map(() => "?").join(", ");
      const updateClause = videoCols.map((c) => `${c} = VALUES(${c})`).join(", ");
      await dbConnection.execute(
        `INSERT INTO service_report_steps (service_id, ${videoCols.join(", ")})
         VALUES (?, ${placeholders})
         ON DUPLICATE KEY UPDATE ${updateClause}`,
        [serviceId, ...videoVals],
      );

      const {
        ensureServiceRecordsStatusBeforeCompletedColumn,
        SQL_PRESERVE_STATUS_BEFORE_COMPLETED,
      } = await import("@/lib/serviceRecordStatusBeforeCompleted");
      await ensureServiceRecordsStatusBeforeCompletedColumn(dbConnection);
      await dbConnection.execute(
        `UPDATE service_records
         SET ${SQL_PRESERVE_STATUS_BEFORE_COMPLETED},
             status = 'COMPLETED',
             completed_date = ?
         WHERE service_id = ?`,
        [completionDate, serviceId],
      );

      // Ensure service_reports row exists
      await dbConnection.execute(
        `INSERT IGNORE INTO service_reports (service_id) VALUES (?)`,
        [serviceId],
      );

      await dbConnection.commit();
    } catch (error) {
      await dbConnection.rollback();
      throw error;
    } finally {
      dbConnection.release();
    }

    return NextResponse.json({ success: true, reportFileUrl });
  } catch (error) {
    console.error("[quick-service-report POST]", error);
    return NextResponse.json(
      { message: error.message || "Could not save report." },
      { status: 500 },
    );
  }
}
