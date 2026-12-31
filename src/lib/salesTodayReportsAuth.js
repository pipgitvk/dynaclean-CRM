import dayjs from "dayjs";
import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { canViewAllEmployeeDailyReports } from "@/lib/dataScope";

export async function resolveTodayReportsRequest(req) {
  const session = await getSessionPayload();
  if (!session?.username) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const { searchParams } = new URL(req.url);
  const role = session?.role ?? session?.userRole ?? null;
  const username = String(session.username).trim();

  let selectedEmployee = searchParams.get("employee") || "all";
  if (!canViewAllEmployeeDailyReports(role)) {
    selectedEmployee = username;
  }

  const isAllTime = searchParams.get("all") === "1";
  if (isAllTime) {
    return {
      username,
      role,
      selectedEmployee,
      isAllTime: true,
      startDate: null,
      endDate: null,
    };
  }

  const rawStart = searchParams.get("startDate");
  const rawEnd = searchParams.get("endDate");
  const startDay = rawStart ? dayjs(rawStart) : dayjs().startOf("day");
  const endDay = rawEnd ? dayjs(rawEnd) : dayjs().endOf("day");

  if (!startDay.isValid() || !endDay.isValid()) {
    return {
      error: NextResponse.json(
        { error: "Valid startDate and endDate are required." },
        { status: 400 }
      ),
    };
  }

  return {
    username,
    role,
    selectedEmployee,
    isAllTime: false,
    startDate: startDay.format("YYYY-MM-DD HH:mm:ss"),
    endDate: endDay.format("YYYY-MM-DD HH:mm:ss"),
  };
}
