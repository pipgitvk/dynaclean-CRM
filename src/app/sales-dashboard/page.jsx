// app/sales-dashboard/page.jsx
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { redirect } from "next/navigation";
import { getDbConnection } from "@/lib/db";
import SalesDashboard from "@/components/Dashboards/SalesDashboard";
import { getReportingManagerForEmployee } from "@/lib/reportingManager";
import { isSalesRole } from "@/lib/isSalesRole";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret";

export default async function SalesDashboardPage() {
  const cookieStore = await cookies();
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
    const role = payload.role;

    if (!isSalesRole(role)) {
      redirect("/user-dashboard");
    }

    const connection = await getDbConnection();

    const [[rows], reportingManagerRaw] = await Promise.all([
      connection.execute(
        `
        SELECT username, email, empId, userRole, profile_pic FROM emplist WHERE username = ?
        UNION
        SELECT username, email, empId, userRole, profile_pic FROM rep_list WHERE username = ?
        `,
        [username, username]
      ),
      getReportingManagerForEmployee(username),
    ]);

    const user = rows[0];
    if (!user) {
      return <p className="text-red-600">User not found</p>;
    }

    let reportingManager = reportingManagerRaw;
    let profileName = user.username;
    let rawPhoto = "";

    const [rmRes, epRes] = await Promise.all([
      reportingManagerRaw
        ? connection
            .execute(
              `SELECT gender FROM rep_list WHERE LOWER(TRIM(username)) = LOWER(TRIM(?))
               UNION ALL
               SELECT gender FROM emplist WHERE LOWER(TRIM(username)) = LOWER(TRIM(?))
               LIMIT 1`,
              [reportingManagerRaw, reportingManagerRaw]
            )
            .catch(() => [[]])
        : Promise.resolve([[]]),
      connection
        .execute(
          `SELECT full_name, profile_photo, updated_profile_photo
           FROM employee_profiles
           WHERE LOWER(username) = LOWER(?) ${user.empId ? "OR empId = ?" : ""}
           LIMIT 1`,
          user.empId ? [username, user.empId] : [username]
        )
        .catch(() => [[]]),
    ]);

    if (reportingManagerRaw) {
      const g = String(rmRes?.[0]?.[0]?.gender || "").trim().toLowerCase();
      const hasTitle = /^(mr|mrs|ms|miss)\b\.?/i.test(reportingManagerRaw);
      if (!hasTitle) {
        if (g === "female") reportingManager = `Miss ${reportingManagerRaw}`;
        else if (g === "male") reportingManager = `Mr. ${reportingManagerRaw}`;
      }
    }

    const prof = epRes?.[0]?.[0];
    if (prof) {
      if (prof.full_name && String(prof.full_name).trim()) {
        profileName = String(prof.full_name).trim();
      }
      const preferredPhoto =
        prof.profile_photo || prof.updated_profile_photo || "";
      if (preferredPhoto && String(preferredPhoto).trim()) {
        rawPhoto = String(preferredPhoto).trim();
      }
    }

    if (!rawPhoto && user.profile_pic) {
      rawPhoto = String(user.profile_pic).trim();
    }

    let photoUrl = "";
    if (rawPhoto) {
      const trimmed = String(rawPhoto).trim();
      if (/^https?:\/\//i.test(trimmed)) {
        photoUrl = trimmed;
      } else if (trimmed.replace(/^\/+/, "").startsWith("employee_profiles/")) {
        photoUrl = `/api/empcrm/profile-asset?path=${encodeURIComponent(
          trimmed.replace(/^\/+/, "")
        )}`;
      } else if (trimmed.startsWith("/")) {
        photoUrl = trimmed;
      } else {
        photoUrl = `/${trimmed}`;
      }
    }

    return (
      <SalesDashboard
        user={{ ...user, displayName: profileName, photoUrl }}
        reportingManager={reportingManager}
      />
    );
  } catch (error) {
    console.error("Sales dashboard error:", error.message);
    return <p className="text-red-600">Failed to load dashboard</p>;
  }
}
