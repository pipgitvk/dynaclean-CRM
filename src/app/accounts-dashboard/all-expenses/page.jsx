import { getSessionPayload } from "@/lib/auth";
import { getDbConnection } from "@/lib/db";
import {
  fetchExpenseDashboardRows,
  fetchServiceEngineerUsernames,
  limitExpenseRowsToServiceEngineers,
} from "@/lib/fetchExpenseDashboardRows";
import { resolveExpenseViewerRole } from "@/lib/expenseViewerScope";
import ExpenseTable from "../../admin-dashboard/expenses/ExpenseTable";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const payload = await getSessionPayload();
  if (!payload) {
    return <p className="p-4 text-red-600">Unauthorized</p>;
  }

  const role = resolveExpenseViewerRole(payload);

  let rows = [];
  let serviceEngineerUsernames = [];
  try {
    rows = await fetchExpenseDashboardRows({ viewerRole: role });
    if (limitExpenseRowsToServiceEngineers(role)) {
      const conn = await getDbConnection();
      serviceEngineerUsernames = await fetchServiceEngineerUsernames(conn);
    }
  } catch (err) {
    console.error("Accounts expenses list fetch failed:", err);
    return <p className="p-4 text-red-600">Could not load expenses.</p>;
  }

  return (
    <div className="mx-auto max-w-7xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-700">Expense Entries - Accounts Dashboard</h1>
      </div>

      <ExpenseTable
        rows={rows}
        role={role}
        serviceEngineerUsernames={serviceEngineerUsernames}
      />
    </div>
  );
}