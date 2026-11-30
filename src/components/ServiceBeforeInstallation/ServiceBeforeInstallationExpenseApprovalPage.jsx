import { requireExpenseApprovalDashboard } from "@/lib/serviceBeforeInstallationAccess";
import { getSessionPayload } from "@/lib/auth";
import { getDbConnection } from "@/lib/db";
import {
  fetchExpenseDashboardRows,
  fetchServiceEngineerUsernames,
  limitExpenseRowsToServiceEngineers,
} from "@/lib/fetchExpenseDashboardRows";
import { resolveExpenseViewerRole } from "@/lib/expenseViewerScope";
import ServiceBeforeInstallationExpenseApprovalClient from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationExpenseApprovalClient";

export const dynamic = "force-dynamic";

export default async function ServiceBeforeInstallationExpenseApprovalPage({
  dashboardBase,
}) {
  await requireExpenseApprovalDashboard(`/${dashboardBase}`);
  const payload = await getSessionPayload();
  const role = resolveExpenseViewerRole(payload);
  const approverUsername = payload?.username ?? "";

  let rows = [];
  let serviceEngineerUsernames = [];
  try {
    rows = await fetchExpenseDashboardRows({ viewerRole: role });
    if (limitExpenseRowsToServiceEngineers(role)) {
      const conn = await getDbConnection();
      serviceEngineerUsernames = await fetchServiceEngineerUsernames(conn);
    }
  } catch (err) {
    console.error("Expense approval dashboard fetch failed:", err);
    return (
      <p className="p-6 text-red-600">
        Could not load expenses. Please try again or use the full expense list.
      </p>
    );
  }

  return (
    <ServiceBeforeInstallationExpenseApprovalClient
      dashboardBase={dashboardBase}
      rows={rows}
      role={role}
      approverUsername={approverUsername}
      serviceEngineerUsernames={serviceEngineerUsernames}
    />
  );
}