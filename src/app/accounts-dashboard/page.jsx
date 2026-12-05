// app/user-dashboard/page.jsx
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { getDbConnection } from "@/lib/db";
import { DASHBOARD_MAP } from "@/components/Dashboards";
import { getReportingManagerForEmployee } from "@/lib/reportingManager";
import { countWarehouseDispatchPending } from "@/lib/warehouseDispatchPendingCount";
import {
  countExpensePendingLinkedStatements,
  limitExpenseRowsToServiceEngineers,
} from "@/lib/fetchExpenseDashboardRows";
import { canAccessExpenseApprovalDashboard } from "@/lib/serviceBeforeInstallationAccess";
import { resolveExpenseViewerRole } from "@/lib/expenseViewerScope";
import { isAccountantRole, hasAccountantHrSummaryAccess } from "@/lib/accountantHrSummaryAccess";
import { countPendingAutoCheckoutApprovals } from "@/lib/countPendingAutoCheckoutApprovals";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret";

export default async function UserDashboardPage() {
  const cookieStore = await cookies();
  // ✅ Prioritize impersonation_token over the regular token
  const token =
    cookieStore.get("impersonation_token")?.value ||
    cookieStore.get("token")?.value;

  if (!token) {
    return <p className="text-red-600">Unauthorized</p>;
  }

  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(JWT_SECRET)
    );

    const username = payload.username;
    const role = resolveExpenseViewerRole(payload);

    const connection = await getDbConnection();

    // The SQL query correctly finds the user based on the username from the token
    const [rows] = await connection.execute(
      `
      SELECT username, email, empId, userRole FROM emplist WHERE username = ?
      UNION
      SELECT username, email, empId, userRole FROM rep_list WHERE username = ?
      `,
      [username, username]
    );

    const user = rows[0];

    // Fetch reporting manager for the user
    const reportingManager = await getReportingManagerForEmployee(username);

    const dispatchPendingsCount = await countWarehouseDispatchPending(connection);

    // warehouse in pendings spare
    const [Warehouseinspare] = await connection.execute(
      `
      SELECT COUNT(*) as Warehouseinspare FROM spare_stock_request WHERE status != 'fulfilled'
      `
    );

    const WarehouseinspareCount = Warehouseinspare[0].Warehouseinspare;

    // warehouse in pendings spare
    const [Warehouseinproducts] = await connection.execute(
      `
      SELECT COUNT(*) as Warehouseinproducts FROM product_stock_request WHERE status != 'fulfilled'
      `
    );

    const WarehouseinproductsCount = Warehouseinproducts[0].Warehouseinproducts;

    // Fetch Service Head counts
    const [serviceCounts] = await connection.execute(
      `
  SELECT
    SUM(status = 'COMPLETED') AS completed_count,
    SUM(status = 'PENDING FOR SPARES') AS pending_spares_count,
    SUM(status = 'PENDING') AS pending_count
  FROM service_records
  `,
      []
    );

    const completedCount = serviceCounts[0].completed_count;
    const pendingSparesCount = serviceCounts[0].pending_spares_count;
    const pendingCount = serviceCounts[0].pending_count;

    if (!user) {
      return <p className="text-red-600">User not found</p>;
    }

    const DashboardComponent = DASHBOARD_MAP[role] || DASHBOARD_MAP["DEFAULT"];
    let showAccountantHrSummaryCards = false;
    let accountantHrSummaryCounts = null;
    if (isAccountantRole(role)) {
      try {
        showAccountantHrSummaryCards = await hasAccountantHrSummaryAccess(
          username,
          role,
        );
        if (showAccountantHrSummaryCards) {
          accountantHrSummaryCounts = {
            attendancePending: 0,
            attendanceTotal: 0,
            autoCheckoutPending: 0,
            leavePending: 0,
          };
          try {
            const [regTotalRows] = await connection.execute(
              `SELECT COUNT(*) AS c
               FROM attendance_regularization_requests
               WHERE YEAR(log_date) = YEAR(CURDATE())
                 AND MONTH(log_date) = MONTH(CURDATE())`,
            );
            const [regPendingRows] = await connection.execute(
              `SELECT COUNT(*) AS c
               FROM attendance_regularization_requests
               WHERE status = 'pending'
                 AND acknowledged_at IS NULL
                 AND YEAR(log_date) = YEAR(CURDATE())
                 AND MONTH(log_date) = MONTH(CURDATE())`,
            );
            accountantHrSummaryCounts.attendancePending = Number(
              regPendingRows[0]?.c ?? 0,
            );
            accountantHrSummaryCounts.attendanceTotal = Number(
              regTotalRows[0]?.c ?? 0,
            );
          } catch (error) {
            console.warn("Accountant attendance summary:", error.message);
          }
          try {
            accountantHrSummaryCounts.autoCheckoutPending =
              await countPendingAutoCheckoutApprovals(connection);
          } catch (error) {
            console.warn("Accountant auto-checkout summary:", error.message);
          }
          try {
            const [pendingLeaveRows] = await connection.execute(
              "SELECT COUNT(*) AS c FROM employee_leaves WHERE status = 'pending'",
            );
            accountantHrSummaryCounts.leavePending = Number(
              pendingLeaveRows[0]?.c ?? 0,
            );
          } catch (error) {
            console.warn("Accountant leave summary:", error.message);
          }
        }
      } catch (error) {
        console.warn("Accountant HR summary cards:", error.message);
        showAccountantHrSummaryCards = false;
        accountantHrSummaryCounts = null;
      }
    }

    const counts = {
      dispatch: dispatchPendingsCount,
      spare: WarehouseinspareCount,
      products: WarehouseinproductsCount,
      completed: completedCount,
      pending: pendingCount,
      pendingSpares: pendingSparesCount,
    };

    let expensePendingLinkedStatements = 0;
    if (canAccessExpenseApprovalDashboard(role)) {
      expensePendingLinkedStatements = await countExpensePendingLinkedStatements(connection, {
        serviceEngineersOnly: limitExpenseRowsToServiceEngineers(role),
      });
    }

    return (
      <DashboardComponent
        user={user}
        reportingManager={reportingManager}
        counts={counts}
        expensePendingLinkedStatements={expensePendingLinkedStatements}
        showAccountantHrSummaryCards={showAccountantHrSummaryCards}
        accountantHrSummaryCounts={accountantHrSummaryCounts}
      />
    );
  } catch (error) {
    console.error("Dashboard error:", error.message);
    return <p className="text-red-600">Failed to load dashboard</p>;
  }
}
