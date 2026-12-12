import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess, isGemSupportSuperAdmin } from "@/lib/gemCrmAuth";
import { ensureGemDirectL1LinksTables } from "@/lib/gemDirectL1Links";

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
    await ensureGemDirectL1LinksTables(conn);
    const [rows] = await conn.execute(`
      SELECT DISTINCT
        l.created_by AS empId,
        COALESCE(
          NULLIF(TRIM(e.username), ''),
          NULLIF(TRIM(r.username), ''),
          CONCAT('Employee #', l.created_by)
        ) AS label
      FROM gem_direct_l1_links l
      LEFT JOIN emplist e ON (e.empId = l.created_by OR e.client_index = l.created_by)
      LEFT JOIN rep_list r ON r.empId = l.created_by
      WHERE l.created_by IS NOT NULL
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
    console.error("[gem-crm/support/direct-l1-links/created-by-options]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load creators", success: false },
      { status: 500 },
    );
  }
}