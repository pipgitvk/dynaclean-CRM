import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { canAccessExpenseApprovalDashboard } from "@/lib/serviceBeforeInstallationAccess";

export async function GET(_req, { params }) {
  const payload = await getSessionPayload();
  if (!payload || !canAccessExpenseApprovalDashboard(payload.role)) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { expenseId } = await params;
  const conn = await getDbConnection();
  const [rows] = await conn.execute("SELECT * FROM expenses WHERE ID = ?", [
    expenseId,
  ]);

  if (!rows?.length) {
    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify(rows[0]), {
    headers: { "Content-Type": "application/json" },
  });
}