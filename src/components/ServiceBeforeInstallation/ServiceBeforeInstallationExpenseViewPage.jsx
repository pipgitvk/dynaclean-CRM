import { getDbConnection } from "@/lib/db";
import { requireExpenseApprovalDashboard } from "@/lib/serviceBeforeInstallationAccess";
import ServiceBeforeInstallationExpenseViewClient from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationExpenseViewClient";

export const dynamic = "force-dynamic";

async function getExpenseById(expenseId) {
  const connection = await getDbConnection();
  const [rows] = await connection.execute(
    "SELECT * FROM expenses WHERE ID = ?",
    [expenseId],
  );
  return rows[0];
}

export default async function ServiceBeforeInstallationExpenseViewPage({
  dashboardBase,
  params,
}) {
  await requireExpenseApprovalDashboard(`/${dashboardBase}`);
  const { expenseId } = await params;
  const expense = await getExpenseById(expenseId);

  if (!expense) {
    return (
      <p className="p-6 text-center text-red-600">Expense not found</p>
    );
  }

  return (
    <ServiceBeforeInstallationExpenseViewClient
      dashboardBase={dashboardBase}
      expenseId={expenseId}
      expense={expense}
    />
  );
}