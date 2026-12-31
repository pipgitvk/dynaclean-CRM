// app/api/dashboard-data/route.js
import { getDbConnection } from "@/lib/db";
import { NextResponse } from "next/server";
import dayjs from "dayjs";
import { getSessionPayload } from "@/lib/auth";
import { canViewAllEmployeeDailyReports } from "@/lib/dataScope";

export async function GET(req) {
  const conn = await getDbConnection();
  const { searchParams } = new URL(req.url);

  // Identify the logged-in user
  const session = await getSessionPayload();
  if (!session?.username) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const username = session.username;
  const role = session?.role ?? session?.userRole ?? null;

  let selectedEmployee = searchParams.get("employee") || "all";
  if (!canViewAllEmployeeDailyReports(role)) {
    // Module-only / employee view: always own data (same as user-dashboard today-reports)
    selectedEmployee = username;
  }

  const startDate = dayjs(searchParams.get("startDate")).format("YYYY-MM-DD HH:mm:ss");
  const endDate = dayjs(searchParams.get("endDate")).format("YYYY-MM-DD HH:mm:ss");

  if (!startDate || !endDate) {
    return NextResponse.json(
      { error: "Start and end dates are required." },
      { status: 400 }
    );
  }

  try {
    // 1. Fetch employee list
    const employeeQuery = `SELECT username FROM rep_list where status = 1`;
    const [employeeRows] = await conn.execute(employeeQuery);
    let employees = employeeRows.map((row) => row.username);

    // Only SUPERADMIN and ADMIN get the full employee list for filtering
    if (!canViewAllEmployeeDailyReports(role)) {
      employees = employees.filter((u) => u === username);
      if (employees.length === 0) {
        employees = [username];
      }
    }

    // 2. Fetch Good Followups
    let followupsQuery = `
      SELECT
        cf.customer_id,
        c.first_name AS name,
        c.phone,
        c.email,
        c.products_interest,
        COALESCE(c.tags, '') AS tags,
        COALESCE(cf.multi_tag, '') AS multi_tag,
        c.state,
        c.lead_campaign,
        c.date_created,
        c.lead_source,
        c.stage,
        c.status,
        COALESCE(cf.call_status, '') AS call_status,
        cf.notes,
        cf.followed_date,
        cf.next_followup_date
      FROM
        customers_followup cf
      JOIN
        customers c ON cf.customer_id = c.customer_id
      WHERE
        cf.followed_date >= ?
        AND cf.followed_date <= ?
    `.trim();
    const followupsParams = [startDate, endDate];
    if (selectedEmployee !== "all") {
      followupsQuery += ` AND c.lead_source = ?`;
      followupsParams.push(selectedEmployee);
    }
    const [followups] = await conn.execute(followupsQuery, followupsParams);

    // 3. Fetch Quotations
    let quotationsQuery = `
      SELECT
        quote_number,
        customer_id,
        company_name,
        emp_name,
        ship_to,
        grand_total
      FROM quotations_records
      WHERE created_at >= ?
        AND created_at <= ?
    `.trim();
    const quotationsParams = [startDate, endDate];
    if (selectedEmployee !== "all") {
      quotationsQuery += ` AND emp_name = ?`;
      quotationsParams.push(selectedEmployee);
    }
    const [quotations] = await conn.execute(quotationsQuery, quotationsParams);

    // 4. Fetch New Orders
    let newOrdersQuery = `
      SELECT
        order_id,
        client_name,
        contact,
        company_name,
        created_by
      FROM neworder
      WHERE created_at >= ?
        AND created_at <= ?
        AND COALESCE(is_cancelled, 0) = 0
        AND (approval_status IS NULL OR approval_status <> 'rejected')
    `.trim();
    const newOrdersParams = [startDate, endDate];
    if (selectedEmployee !== "all") {
      newOrdersQuery += ` AND created_by = ?`;
      newOrdersParams.push(selectedEmployee);
    }
    const [newOrders] = await conn.execute(newOrdersQuery, newOrdersParams);

    // 5. Fetch Demo Registrations
    let demosQuery = `
      SELECT
        customer_name,
        mobile,
        company,
        demo_date_time,
        demo_address,
        username,
        machine1,
        model1,
        machine2,
        model2,
        machine3,
        model3,
        demo_status
      FROM demoregistration
      WHERE created_at >= ?
        AND created_at <= ?
    `.trim();
    const demosParams = [startDate, endDate];
    if (selectedEmployee !== "all") {
      demosQuery += ` AND username = ?`;
      demosParams.push(selectedEmployee);
    }
    const [demos] = await conn.execute(demosQuery, demosParams);

    // 6. Fetch Completed Visits (schedule_visit)
    let completedVisits = [];
    try {
      let visitsQuery = `
        SELECT
          id,
          customer_id,
          customer_name,
          contact,
          location,
          model,
          visit_status,
          scheduled_date,
          visit_date,
          created_by,
          assigned_to
        FROM schedule_visit
        WHERE LOWER(TRIM(COALESCE(visit_status, ''))) IN ('completed', 'visited', 'complete')
          AND COALESCE(visit_date, updated_at, scheduled_date) >= ?
          AND COALESCE(visit_date, updated_at, scheduled_date) <= ?
      `.trim();
      const visitsParams = [startDate, endDate];
      if (selectedEmployee !== "all") {
        visitsQuery += ` AND (TRIM(created_by) = TRIM(?) OR TRIM(assigned_to) = TRIM(?))`;
        visitsParams.push(selectedEmployee, selectedEmployee);
      }
      const [visitRows] = await conn.execute(visitsQuery, visitsParams);
      completedVisits = visitRows || [];
    } catch {
      completedVisits = [];
    }

    // 7. Fetch Completed Online Demos (demoregistration)
    let completedDemos = [];
    try {
      let completedDemosQuery = `
        SELECT
          customer_name,
          mobile,
          company,
          demo_date_time,
          demo_address,
          username,
          machine1,
          model1,
          machine2,
          model2,
          machine3,
          model3,
          demo_status
        FROM demoregistration
        WHERE LOWER(TRIM(COALESCE(demo_status, ''))) IN ('complete', 'completed')
          AND COALESCE(demo_date_time, created_at) >= ?
          AND COALESCE(demo_date_time, created_at) <= ?
      `.trim();
      const completedDemosParams = [startDate, endDate];
      if (selectedEmployee !== "all") {
        completedDemosQuery += ` AND TRIM(username) = TRIM(?)`;
        completedDemosParams.push(selectedEmployee);
      }
      const [demoDoneRows] = await conn.execute(
        completedDemosQuery,
        completedDemosParams
      );
      completedDemos = demoDoneRows || [];
    } catch {
      completedDemos = [];
    }

    return NextResponse.json({
      employees,
      followups,
      quotations,
      newOrders,
      demos,
      completedVisits,
      completedDemos,
    });
  } catch (error) {
    console.error("Database query error:", error);
    const msg = String(error?.message || "");
    if (msg.toLowerCase().includes("too many connections")) {
      return NextResponse.json({
        employees: username ? [username] : [],
        followups: [],
        quotations: [],
        newOrders: [],
        demos: [],
        completedVisits: [],
        completedDemos: [],
        warning: "DB overloaded (too many connections)",
      });
    }
    return NextResponse.json({ error: "Failed to fetch data" }, { status: 500 });
  }
}