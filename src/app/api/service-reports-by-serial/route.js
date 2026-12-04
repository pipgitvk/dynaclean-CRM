import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { sqlTrimUtf8Eq, sqlTrimUtf8EqColumns } from "@/lib/sqlUtf8Compare";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const serial_number = String(searchParams.get("serial_number") || "").trim();

    if (!serial_number) {
      return NextResponse.json({ message: "serial_number is required" }, { status: 400 });
    }

    const conn = await getDbConnection();

    const [rows] = await conn.execute(
      `SELECT
         sr.service_id,
         sr.serial_number,
         sr.service_type,
         sr.status,
         sr.complaint_date,
         sr.reg_date,
         sr.planned_date,
         sr.completed_date,
         sr.complaint_summary,
         wp.customer_name,
         wp.model,
         srep.id AS report_id,
         srep.service_date,
         srep.nature_of_complaint,
         srep.action_taken
       FROM service_records sr
       LEFT JOIN warranty_products wp
         ON ${sqlTrimUtf8EqColumns("sr.serial_number", "wp.serial_number")}
       LEFT JOIN (
         SELECT
           srep.service_id,
           srep.id,
           srep.service_date,
           srep.nature_of_complaint,
           srep.action_taken
         FROM service_reports srep
         INNER JOIN (
           SELECT service_id, MAX(id) AS max_id
           FROM service_reports
           GROUP BY service_id
         ) latest
           ON latest.service_id = srep.service_id
          AND latest.max_id = srep.id
       ) srep ON srep.service_id = sr.service_id
       WHERE ${sqlTrimUtf8Eq("sr.serial_number")}
       ORDER BY COALESCE(sr.complaint_date, sr.reg_date) DESC, sr.service_id DESC`,
      [serial_number],
    );

    const reports = (rows || []).map((row) => ({
      report_id: row.report_id || null,
      service_id: row.service_id,
      serial_number: row.serial_number || serial_number,
      service_type: row.service_type || null,
      status: row.status || null,
      report_date:
        row.service_date ||
        row.completed_date ||
        row.complaint_date ||
        row.reg_date,
      complaint_date: row.complaint_date || row.reg_date,
      reg_date: row.reg_date,
      completed_date: row.completed_date,
      customer_name: row.customer_name || null,
      model: row.model || null,
      complaint_summary: row.complaint_summary || null,
      nature_of_complaint: row.nature_of_complaint || row.complaint_summary || null,
      action_taken: row.action_taken || null,
    }));

    return NextResponse.json({ serial_number, reports });
  } catch (error) {
    console.error("[service-reports-by-serial] error:", error);
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}
