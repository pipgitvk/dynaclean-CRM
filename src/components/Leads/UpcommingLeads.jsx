// app/components/task/UpcomingLeads.jsx
import { getDbConnection } from "@/lib/db";
import TaskTable from "./TaskTable";
import UpcomingLeadsCards from "./UpcomingLeadsCards";
import UpcomingLeadsTableWithHeader from "./UpcomingLeadsTableWithHeader";
import { Suspense } from "react";
import Link from "next/link";
import { sqlServiceSupportCustomerScope } from "@/lib/serviceSupportTeamScope";
import UpcomingEnquirySummaryCards from "./UpcomingEnquirySummaryCards";

export default async function UpcomingLeads({
  leadSource,
  userRole = "",
  compact = false,
  variant = "default",
  dashboardPrefix = "/user-dashboard",
}) {
  const connection = await getDbConnection();

  const isServiceSupport = userRole === "SERVICE SUPPORT";
  const followupCol = isServiceSupport
    ? "cf.service_next_followup"
    : "cf.next_followup_date";
  const ownerWhere = isServiceSupport
    ? sqlServiceSupportCustomerScope("c")
    : `(c.lead_source = ? OR c.sales_representative = ? OR c.assigned_to = ?)`;
  const ownerParams = isServiceSupport
    ? []
    : [leadSource, leadSource, leadSource];

  const [newStatusRows, [followupAggRows]] = await Promise.all([
    connection
      .execute(
        isServiceSupport
          ? `
        SELECT COUNT(*) as count
        FROM customers c
        WHERE ${sqlServiceSupportCustomerScope("c")}
          AND TRIM(LOWER(c.status)) = 'new'
        `
          : `
        SELECT COUNT(*) as count
        FROM customers c
        WHERE (c.lead_source = ? OR c.sales_representative = ? OR c.assigned_to = ?)
          AND TRIM(LOWER(c.status)) = 'new'
        `,
        isServiceSupport ? [] : [leadSource, leadSource, leadSource]
      )
      .then(([r]) => r),
    connection.execute(
      `
      SELECT
        SUM(CASE WHEN DATE(${followupCol}) = CURDATE() THEN 1 ELSE 0 END) AS today_count,
        SUM(CASE WHEN ${followupCol} IS NOT NULL AND DATE(${followupCol}) < CURDATE() THEN 1 ELSE 0 END) AS overdue_count
      FROM customers c
      INNER JOIN (
        SELECT t1.customer_id, t1.next_followup_date, t1.service_next_followup
        FROM customers_followup t1
        INNER JOIN (
          SELECT customer_id, MAX(s_no) AS max_sno
          FROM customers_followup
          GROUP BY customer_id
        ) t2 ON t1.s_no = t2.max_sno
      ) cf ON cf.customer_id = c.customer_id
      WHERE ${ownerWhere}
        AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
      `,
      ownerParams
    ),
  ]);

  const newStatusCount = Number(newStatusRows[0]?.count || 0);
  const todayFollowupCount = Number(followupAggRows[0]?.today_count || 0);
  const overdueFollowupCount = Number(followupAggRows[0]?.overdue_count || 0);

  // Table rows query - ONLY needed when !compact (TaskTable rendered).
  // Skipping this on compact/sales dashboards avoids fetching hundreds of unused cf.* rows!
  let Tablerows = [];

  if (!compact) {
    if (isServiceSupport) {
      [Tablerows] = await connection.execute(
        `
        SELECT cf.*, c.status, c.stage, c.company, c.customer_id, c.first_name, c.phone, c.products_interest
        FROM customers c
        LEFT JOIN customers_followup cf 
          ON cf.customer_id = c.customer_id
          AND cf.time_stamp = (
            SELECT MAX(time_stamp) 
            FROM customers_followup 
            WHERE customer_id = c.customer_id
          )
        WHERE ${sqlServiceSupportCustomerScope("c")}
        ORDER BY cf.service_next_followup ASC
        `
      );
    } else {
      // All other roles: filter by lead_source
      [Tablerows] = await connection.execute(
        `
        SELECT cf.*, c.status, c.stage, c.company, c.customer_id, c.first_name, c.phone, c.products_interest
        FROM customers c
        LEFT JOIN customers_followup cf 
          ON cf.customer_id = c.customer_id
          AND cf.time_stamp = (
            SELECT MAX(time_stamp) 
            FROM customers_followup 
            WHERE customer_id = c.customer_id
          )
        WHERE c.lead_source = ?
          AND c.status != 'DENIED'
        ORDER BY cf.next_followup_date ASC
        `,
        [leadSource]
      );
    }
  }

  const isExactSales =
    variant === "sales" &&
    String(userRole || "").trim().toUpperCase() === "SALES";
  const isSales = variant === "sales";
  const shellClass = isSales
    ? "flex h-full flex-col"
    : compact
      ? ""
      : "bg-white rounded-xl shadow-md p-5 mx-auto mt-2";

  return (
    <div className={shellClass}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            className={
              isExactSales
                ? "sales-theme-accent-text text-lg font-bold"
                : variant === "sales"
                  ? "text-lg font-bold text-violet-700"
                  : compact
                    ? "text-base font-semibold text-slate-800"
                    : "text-2xl font-bold text-violet-700"
            }
          >
            {isExactSales ? "Upcoming Enquiries & Follow-ups" : "Upcoming Enquiry"}
          </h2>
          {compact && !isExactSales && (
            <Suspense fallback={<p className="text-xs text-slate-400 mt-0.5">Loading...</p>}>
              <UpcomingLeadsTableWithHeader
                leadSource={leadSource}
                userRole={userRole}
                dashboardPrefix={dashboardPrefix}
                showHeaderOnly={true}
              />
            </Suspense>
          )}
        </div>
        {!isExactSales && (
          <div className="flex items-center gap-2">
            {compact ? (
              <>
                <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-sm font-bold text-violet-700">
                  ({newStatusCount})
                </span>
                <span className="text-sm font-medium text-slate-500">
                  New Leads
                </span>
              </>
            ) : (
              <>
                <span className="text-base font-medium text-gray-600">
                  New Leads
                </span>
                <Link
                  href={`${dashboardPrefix}/customers?status=New`}
                  className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-violet-600 px-2.5 text-sm font-bold text-white shadow transition hover:bg-violet-700"
                >
                  {newStatusCount}
                </Link>
              </>
            )}
          </div>
        )}
      </div>

      {isExactSales && (
        <UpcomingEnquirySummaryCards
          freshCount={newStatusCount}
          todayCount={todayFollowupCount}
          overdueCount={overdueFollowupCount}
          leadSource={leadSource}
          dashboardPrefix={dashboardPrefix}
        />
      )}

      {!isExactSales && (
        <div className="relative min-h-0 flex-1 overflow-hidden break-words">
          <Suspense
            fallback={<div className="flex gap-4 py-5">Loading cards...</div>}
          >
            <UpcomingLeadsCards
              leadSource={leadSource}
              userRole={userRole}
              compact={compact}
              variant={variant}
              dashboardPrefix={dashboardPrefix}
            />
          </Suspense>

          {/* Show table when we have date filters - only in compact/dashboard view */}
          {compact && (
            <Suspense
              fallback={<div className="py-5">Loading filtered data...</div>}
            >
              <UpcomingLeadsTableWithHeader
                leadSource={leadSource}
                userRole={userRole}
                dashboardPrefix={dashboardPrefix}
                showHeaderOnly={false}
              />
            </Suspense>
          )}
        </div>
      )}
      {!compact && <TaskTable tasks={Tablerows} userRole={userRole} />}
    </div>
  );
}
