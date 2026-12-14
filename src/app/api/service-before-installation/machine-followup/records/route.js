import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { ensureFollowupMachineTable } from "@/lib/ensureFollowupMachineTable";
import { getDbConnection } from "@/lib/db";
import { isAllowedMachineFollowupAction } from "@/lib/machineFollowupFormConstants";

async function ensureFollowupMachineColumns(conn) {
  const [cols] = await conn.execute(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'followup_machine'
       AND COLUMN_NAME = 'added_by'`,
  );
  if (!cols?.length) {
    await conn.execute(
      `ALTER TABLE followup_machine ADD COLUMN added_by VARCHAR(100) NULL AFTER notes`,
    );
  }
  try {
    await conn.execute(`ALTER TABLE followup_machine DROP INDEX uq_followup_machine_customer`);
  } catch {
    // already removed or never existed
  }
}

export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const customerId = Number(
      new URL(request.url).searchParams.get("customer_id") || "",
    );
    if (!Number.isFinite(customerId) || customerId <= 0) {
      return NextResponse.json(
        { success: false, error: "customer_id is required" },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    await ensureFollowupMachineTable();
    await ensureFollowupMachineColumns(conn);

    const [rows] = await conn.execute(
      `SELECT
         id,
         customer_id,
         machine_id,
         serial_number,
         next_followup_date,
         last_followup_action,
         last_followup_at,
         notes,
         added_by,
         created_at
       FROM followup_machine
       WHERE customer_id = ?
       ORDER BY COALESCE(last_followup_at, created_at) DESC, id DESC
       LIMIT 200`,
      [customerId],
    );

    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    console.error("[machine-followup/records GET]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => ({}));
    const customerId = Number(body.customer_id);
    if (!Number.isFinite(customerId) || customerId <= 0) {
      return NextResponse.json(
        { success: false, error: "customer_id is required" },
        { status: 400 },
      );
    }

    const machineId = Number(body.machine_id) || null;
    const serial = String(body.serial_number || "").trim() || null;
    const action = String(body.last_followup_action || body.action || "").trim();
    const notes = String(body.notes || "").trim();
    const nextRaw = String(body.next_followup_date || "").trim();
    const next_followup_date = nextRaw || null;

    if (!action || !isAllowedMachineFollowupAction(action)) {
      return NextResponse.json(
        { success: false, error: "Valid follow-up action is required (Call, Message, or Site visit)" },
        { status: 400 },
      );
    }
    if (!notes) {
      return NextResponse.json(
        { success: false, error: "Notes are required" },
        { status: 400 },
      );
    }
    if (!next_followup_date) {
      return NextResponse.json(
        { success: false, error: "Next follow-up date is required" },
        { status: 400 },
      );
    }

    const addedBy =
      String(auth.payload?.username || auth.payload?.name || "unknown").trim() || "unknown";

    const conn = await getDbConnection();
    await ensureFollowupMachineTable();
    await ensureFollowupMachineColumns(conn);

    const followedAt = new Date();
    const [result] = await conn.execute(
      `INSERT INTO followup_machine (
         customer_id,
         machine_id,
         serial_number,
         next_followup_date,
         last_followup_action,
         last_followup_at,
         notes,
         added_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        customerId,
        machineId,
        serial,
        next_followup_date,
        action || null,
        followedAt,
        notes || null,
        addedBy,
      ],
    );

    return NextResponse.json({
      success: true,
      id: result.insertId,
    });
  } catch (error) {
    console.error("[machine-followup/records POST]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}