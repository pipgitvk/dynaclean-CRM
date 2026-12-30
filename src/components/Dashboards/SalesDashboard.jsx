// components/Dashboards/SalesDashboard.jsx

import UpcomingTasks from "@/components/task/UpcomingTasks";
import UpcomingLeads from "@/components/Leads/UpcommingLeads";
import HotLeadsCards from "@/components/Leads/HotLeadsCards";
import VeryGoodCustomersCard from "@/components/Customers/VeryGoodCustomersCard";
import TodayReportButton from "@/components/TodayReportButton";
import TodaysReportingButton from "@/components/TodaysReportingButton";
import PaymentPendingButton from "@/components/PaymentPendingCircle";
import ScheduleVisitCard from "@/components/scheduleVisit/ScheduleVisitCard";
import ManualPaymentUpcomingFollowups from "@/components/manual-payments/ManualPaymentUpcomingFollowups";
import TeamProspectsQuickCard from "@/components/prospects/TeamProspectsQuickCard";
import SalesTargetQuickCard from "@/components/targets/SalesTargetQuickCard";
import L1LinksSalesCard from "@/components/gem-crm/L1LinksSalesCard";
import SalesProfileBanner from "@/components/Dashboards/SalesProfileBanner";
import SalesQuickActionCards from "@/components/Dashboards/SalesQuickActionCards";
import UpcomingAssignedInquiries from "@/components/Dashboards/UpcomingAssignedInquiries";

const salesCard =
  "sales-theme-section relative overflow-hidden flex min-h-0 flex-col rounded-2xl border p-5 shadow-sm";

const legacySalesCard =
  "flex min-h-0 flex-col rounded-xl border border-slate-100 bg-white p-4 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.08),0_2px_4px_-2px_rgba(0,0,0,0.05)] md:p-5";

export default function SalesDashboard({ user, reportingManager }) {
  const isExactSales =
    String(user?.userRole || "").trim().toUpperCase() === "SALES";

  if (!isExactSales) {
    return (
      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        {/* Top stats — original layout for non-SALES roles (e.g. SALES CUM BACKOFFICE) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-8">
          <L1LinksSalesCard />
          <TodaysReportingButton variant="sales" />
          <PaymentPendingButton variant="sales" monthly />
          <TodayReportButton variant="sales" />
          <ScheduleVisitCard
            variant="sales"
            href="/sales-dashboard/schedule-visits"
          />
          <VeryGoodCustomersCard />
          <SalesTargetQuickCard />
          <TeamProspectsQuickCard />
        </div>

        <ManualPaymentUpcomingFollowups dashboardPrefix="/sales-dashboard" />

        {/* Main + right sidebar layout */}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          {/* Left: Upcoming Enquiry */}
          <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
            <div className={`${legacySalesCard} min-h-[380px]`}>
              <UpcomingLeads
                leadSource={user.username}
                userRole={user.userRole}
                compact
                variant="sales"
                dashboardPrefix="/sales-dashboard"
              />
            </div>
          </div>

          {/* Right: Hot Leads + Tasks */}
          <div className="flex min-w-0 flex-col gap-5 xl:col-span-4">
            <div className={`${legacySalesCard} min-h-[320px]`}>
              <HotLeadsCards
                leadSource={user.username}
                compact
                dashboardPrefix="/sales-dashboard"
              />
            </div>

            <div className={`${legacySalesCard} min-h-[280px]`}>
              <UpcomingTasks
                leadSource={user.username}
                compact
                variant="sales"
                dashboardPrefix="/sales-dashboard"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] min-[1670px]:max-w-none space-y-5">
      {/* Profile + Target vs Achieved (exact SALES role only) */}
      <SalesProfileBanner
        name={user?.displayName || user?.username}
        empId={user?.empId}
        role={user?.userRole}
        reportingManager={reportingManager}
        photoUrl={user?.photoUrl}
      />

      {/* Quick Action Cards below Profile & Target vs Achieved */}
      <SalesQuickActionCards />

      <ManualPaymentUpcomingFollowups dashboardPrefix="/sales-dashboard" />

      {/* Side-by-side inquiry sections */}
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-2">
        <div className={salesCard}>
          <span
            aria-hidden
            className="sales-theme-orb pointer-events-none absolute -bottom-12 -right-12 h-44 w-44 rounded-full blur-2xl"
          />
          <span
            aria-hidden
            className="sales-theme-orb-soft pointer-events-none absolute -top-10 -left-10 h-32 w-32 rounded-full blur-2xl"
          />
          <div className="relative flex h-full flex-col">
            <UpcomingLeads
              leadSource={user.username}
              userRole={user.userRole}
              compact
              variant="sales"
              dashboardPrefix="/sales-dashboard"
            />
          </div>
        </div>

        <div className={salesCard}>
          <span
            aria-hidden
            className="sales-theme-orb pointer-events-none absolute -bottom-12 -right-12 h-44 w-44 rounded-full blur-2xl"
          />
          <span
            aria-hidden
            className="sales-theme-orb-soft pointer-events-none absolute -top-10 -left-10 h-32 w-32 rounded-full blur-2xl"
          />
          <div className="relative flex h-full flex-col">
            <UpcomingAssignedInquiries />
          </div>
        </div>
      </div>
    </div>
  );
}
