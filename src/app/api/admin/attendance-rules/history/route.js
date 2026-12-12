import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getMainSessionPayload } from "@/lib/auth";
import {
  canManageAttendanceRules,
  resolveRoleForAttendanceAdmin,
} from "@/lib/adminAttendanceRulesAuth";
import {
  displayHistoryValue,
  fetchAttendanceRulesHistory,
} from "@/lib/attendanceRulesHistory";

export async function GET(req) {
  try {
    const payload = await getMainSessionPayload();
    if (!payload?.username) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    const role = await resolveRoleForAttendanceAdmin(payload);
    if (!canManageAttendanceRules(role)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });

    const { searchParams } = new URL(req.url);
    const limit = searchParams.get("limit");
    const offset = searchParams.get("offset");

    const conn = await getDbConnection();
    const { rows, total } = await fetchAttendanceRulesHistory(conn, { limit, offset });

    const data = rows.map((r) => ({
      id: r.id,
      scope: r.scope,
      targetUsername: r.target_username,
      fieldKey: r.field_key,
      fieldLabel: r.field_label,
      oldValue: displayHistoryValue(r.field_key, r.old_value),
      newValue: displayHistoryValue(r.field_key, r.new_value),
      changedBy: r.changed_by,
      createdAt: r.created_at,
    }));

    return NextResponse.json({ success: true, data, total });
  } catch (error) {
    console.error("admin attendance-rules history GET:", error);
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}