import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess, isGemSupportSuperAdmin } from "@/lib/gemCrmAuth";

/** Distinct bid creators for SUPERADMIN filter dropdown on GEM Support submissions. */
export async function GET() {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const role = auth.payload?.role ?? auth.payload?.userRole;
    if (!isGemSupportSuperAdmin(role)) {
      return NextResponse.json({ success: true, data: [] });
    }

    const conn = await getDbConnection();
    const [rows] = await conn.execute(`
      SELECT DISTINCT
        b.created_by AS empId,
        COALESCE(
          NULLIF(TRIM(e.username), ''),
          NULLIF(TRIM(r.username), ''),
          CONCAT('Employee #', b.created_by)
        ) AS label
      FROM bids b
      LEFT JOIN emplist e ON (e.empId = b.created_by OR e.client_index = b.created_by)
      LEFT JOIN rep_list r ON r.empId = b.created_by
      WHERE b.created_by IS NOT NULL
      ORDER BY label ASC
    `);

    const data = (rows || [])
      .map((row) => ({
        empId: row.empId,
        label: String(row.label || "").trim() || `Employee #${row.empId}`,
      }))
      .filter((row) => row.empId != null);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[gem-crm/support/bids/created-by-options]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load creators", success: false },
      { status: 500 },
    );
  }
}