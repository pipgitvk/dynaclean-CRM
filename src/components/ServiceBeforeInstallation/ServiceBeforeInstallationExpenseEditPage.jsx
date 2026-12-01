import { getDbConnection } from "@/lib/db";
import { requireExpenseApprovalDashboard } from "@/lib/serviceBeforeInstallationAccess";
import ServiceBeforeInstallationExpenseEditClient from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationExpenseEditClient";

export const dynamic = "force-dynamic";

async function getExpenseById(expenseId) {
  const connection = await getDbConnection();
  const [rows] = await connection.execute(
    "SELECT approval_status FROM expenses WHERE ID = ?",
    [expenseId],
  );
  return rows[0];
}

export default async function ServiceBeforeInstallationExpenseEditPage({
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

  if (
    expense.approval_status === "Approved" ||
    expense.approval_status === "Rejected"
  ) {
    return (
      <p className="p-6 text-center text-red-600">
        Approved or rejected expenses cannot be edited.
      </p>
    );
  }

  return (
    <ServiceBeforeInstallationExpenseEditClient
      dashboardBase={dashboardBase}
      expenseId={expenseId}
    />
  );
}