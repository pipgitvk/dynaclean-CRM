import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getEmployeeAttendanceSchedule } from "@/lib/employeeAttendanceSchedule";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret";

/** GET — tea/lunch/evening break times from employee_attendance_schedule */
export async function GET(req) {
  try {
    const cookieStore = await cookies();
    const token =
      cookieStore.get("impersonation_token")?.value ||
      cookieStore.get("token")?.value;

    if (!token) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(JWT_SECRET)
    );

    const { searchParams } = new URL(req.url);
    const fromQuery = searchParams.get("username")?.trim() || null;
    const fromToken = payload.username ? String(payload.username).trim() : null;
    const username = fromQuery || fromToken;

    if (!username) {
      return Response.json({ error: "Username required" }, { status: 400 });
    }

    const tried = new Set();
    let rules = null;
    let source = "default";
    let resolvedFor = username;
    for (const name of [fromQuery, fromToken, username].filter(Boolean)) {
      const key = String(name).trim();
      if (!key || tried.has(key)) continue;
      tried.add(key);
      const row = await getEmployeeAttendanceSchedule(key);
      if (row.source === "employee") {
        rules = row.rules;
        source = row.source;
        resolvedFor = key;
        break;
      }
      if (!rules) {
        rules = row.rules;
        source = row.source;
        resolvedFor = key;
      }
    }

    return Response.json(
      { rules, source, table: "employee_attendance_schedule", resolvedFor },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    console.error("Error fetching attendance rules:", error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
