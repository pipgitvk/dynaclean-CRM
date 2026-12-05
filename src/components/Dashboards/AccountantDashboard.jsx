// components/Dashboards/AccountantDashboard.jsx
import UpcomingTasks from "@/components/task/UpcomingTasks";
import AccountantPendingCards from "@/components/AccountantPendingCards";
import AccountantExpenseApprovalKpiCard from "@/components/AccountantExpenseApprovalKpiCard";
import ManualPaymentUpcomingFollowups from "@/components/manual-payments/ManualPaymentUpcomingFollowups";
import { AlertTriangle, Calendar, Plane } from "lucide-react";
import { ACCOUNTANT_HR_SUMMARY_CARD_HREFS } from "@/lib/accountantHrSummaryAccess";

export default function AccountantDashboard({
  user,
  reportingManager,
  counts,
  expensePendingLinkedStatements = 0,
  showAccountantHrSummaryCards = false,
  accountantHrSummaryCounts = null,
}) {
  return (
    <div className="space-y-4 md:space-y-5">
      <AccountantExpenseApprovalKpiCard count={expensePendingLinkedStatements} />

      {showAccountantHrSummaryCards && accountantHrSummaryCounts && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
          <a
            href={ACCOUNTANT_HR_SUMMARY_CARD_HREFS.attendance}
            className="block min-h-[140px] rounded-lg border-l-4 border-orange-500 bg-white p-4 text-black shadow-md transition-shadow hover:shadow-lg"
          >
            <div className="flex items-center gap-2 mb-2">
              <Calendar className="h-5 w-5 shrink-0 text-orange-500" />
              <h2 className="text-sm font-bold leading-tight">Attendance</h2>
            </div>
            <p className={`mt-1 text-2xl font-bold ${accountantHrSummaryCounts.attendancePending === 0 ? "text-green-600" : "text-red-600"}`}>
              {accountantHrSummaryCounts.attendancePending}
            </p>
            <p className="mt-0.5 text-xs text-gray-600">
              This month · {accountantHrSummaryCounts.attendanceTotal} total
            </p>
          </a>

          <a
            href={ACCOUNTANT_HR_SUMMARY_CARD_HREFS.autoCheckout}
            className="block min-h-[140px] rounded-lg border-l-4 border-rose-500 bg-white p-4 text-black shadow-md transition-shadow hover:shadow-lg"
          >
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-500" />
              <h2 className="text-sm font-bold leading-tight">Auto check-out</h2>
            </div>
            <p className={`mt-1 text-2xl font-bold ${accountantHrSummaryCounts.autoCheckoutPending === 0 ? "text-green-600" : "text-red-600"}`}>
              {accountantHrSummaryCounts.autoCheckoutPending}
            </p>
            <p className="mt-0.5 text-xs text-gray-600">Pending · this month</p>
          </a>

          <a
            href={ACCOUNTANT_HR_SUMMARY_CARD_HREFS.leave}
            className="block min-h-[140px] rounded-lg border-l-4 border-cyan-500 bg-white p-4 text-black shadow-md transition-shadow hover:shadow-lg"
          >
            <div className="flex items-center gap-2 mb-2">
              <Plane className="h-5 w-5 shrink-0 text-cyan-500" />
              <h2 className="text-sm font-bold leading-tight">Leave Approvals</h2>
            </div>
            <p className={`mt-1 text-2xl font-bold ${accountantHrSummaryCounts.leavePending === 0 ? "text-green-600" : "text-red-600"}`}>
              {accountantHrSummaryCounts.leavePending}
            </p>
          </a>
        </div>
      )}

      {/* Today's Pending Summary Cards */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <AccountantPendingCards />
      </div>

      <ManualPaymentUpcomingFollowups dashboardPrefix="/accounts-dashboard" />

      {/* Tasks */}
      <div className="rounded-2xl border border-slate-200 bg-white p-1 shadow-sm md:p-2">
        <UpcomingTasks leadSource={user.username} dashboardPrefix="/accounts-dashboard" />
      </div>
    </div>
  );
}
