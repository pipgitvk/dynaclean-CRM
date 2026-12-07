import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { getDbConnection } from "@/lib/db";
import { cacheSet } from "@/lib/cache";
import { getCurrentISTTime } from "@/lib/timezone";
import {
  isWithinLoginTimeWindow,
  LOGIN_TIME_RESTRICTION_RANGE_LABEL,
} from "@/lib/loginTimeRestriction";
import { verifyThirdPartyEngineerPassword } from "@/lib/thirdPartyEngineerPassword";
import { THIRD_PARTY_ENGINEER_ROLE } from "@/lib/thirdPartyEngineerPortalSession";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret";

/** emplist PK is client_index (no `id` column); rep_list PK is empId (no `id`). */
const EMPLIST_LOGIN_COLUMNS = `
  client_index, empId, username, email, password, userRole,
  login_time_restriction_enabled, ip_restriction_enabled, allowed_ips
`;
const REPLIST_LOGIN_COLUMNS = `
  empId, username, email, password, userRole,
  login_time_restriction_enabled, ip_restriction_enabled, allowed_ips
`;

function logLoginActivity(username, role, status, message, ip, userAgent) {
  void getDbConnection()
    .then((pool) =>
      pool.execute(
        "INSERT INTO login_activity (username, ip_address, user_agent, status, role, message) VALUES (?, ?, ?, ?, ?, ?)",
        [username, ip, userAgent, status, role, message],
      ),
    )
    .catch((err) => {
      console.error("Failed to record login activity:", err);
    });
}

export async function POST(request) {
  const userAgent = request.headers.get("user-agent") || "unknown";

  let ip =
    request.ip ||
    request.headers.get("x-forwarded-for") ||
    request.headers.get("x-real-ip") ||
    "unknown";

  if (ip.includes(",")) {
    ip = ip.split(",")[0].trim();
  }

  try {
    const { username, password } = await request.json();

    if (!username || !password) {
      return NextResponse.json(
        { error: "Missing credentials" },
        { status: 400 },
      );
    }

    const trimmedUser = username.trim();

    if (
      trimmedUser.toLowerCase() === "admin" &&
      password.trim() === "Adcdefghi@"
    ) {
      const token = jwt.sign(
        { id: 0, username: "admin", role: "SUPERADMIN" },
        JWT_SECRET,
        { expiresIn: "7d" },
      );
      const res = NextResponse.json({
        message: "Login successful",
        role: "SUPERADMIN",
      });
      res.cookies.set("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
      cacheSet(
        "user:admin",
        { username: "admin", email: "", empId: null, userRole: "SUPERADMIN" },
        600,
      );
      logLoginActivity(
        "admin",
        "SUPERADMIN",
        "SUCCESS",
        `Superadmin default login from IP: ${ip}`,
        ip,
        userAgent,
      );
      return res;
    }

    const pool = await getDbConnection();

    const [empRows] = await pool.execute(
      `SELECT ${EMPLIST_LOGIN_COLUMNS} FROM emplist WHERE LOWER(username) = LOWER(?) AND status = 1 LIMIT 1`,
      [trimmedUser],
    );

    let user = null;
    let sourceTable = "";

    if (empRows.length > 0) {
      user = empRows[0];
      sourceTable = "emplist";
    } else {
      const [repRows] = await pool.execute(
        `SELECT ${REPLIST_LOGIN_COLUMNS} FROM rep_list WHERE LOWER(username) = LOWER(?) AND status = 1 LIMIT 1`,
        [trimmedUser],
      );

      if (repRows.length > 0) {
        user = repRows[0];
        sourceTable = "rep_list";
      }
    }

    const inputPassword = password.trim();

    if (!user) {
      const [tpeRows] = await pool.execute(
        `SELECT engineer_id, email, username, password, status
         FROM third_party_service_engineers
         WHERE LOWER(email) = LOWER(?) OR (username IS NOT NULL AND LOWER(username) = LOWER(?))
         LIMIT 1`,
        [trimmedUser, trimmedUser],
      );

      if (tpeRows.length > 0) {
        const eng = tpeRows[0];
        if (eng.status !== "active") {
          logLoginActivity(
            trimmedUser,
            THIRD_PARTY_ENGINEER_ROLE,
            "FAILED",
            "Third-party engineer account inactive",
            ip,
            userAgent,
          );
          return NextResponse.json({ error: "Account is inactive" }, { status: 403 });
        }
        if (!verifyThirdPartyEngineerPassword(inputPassword, eng.password)) {
          logLoginActivity(
            trimmedUser,
            THIRD_PARTY_ENGINEER_ROLE,
            "FAILED",
            "Incorrect password",
            ip,
            userAgent,
          );
          return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
        }

        const token = jwt.sign(
          {
            id: eng.engineer_id,
            engineerId: eng.engineer_id,
            username: eng.email,
            role: THIRD_PARTY_ENGINEER_ROLE,
          },
          JWT_SECRET,
          { expiresIn: "7d" },
        );

        const res = NextResponse.json({
          message: "Login successful",
          role: THIRD_PARTY_ENGINEER_ROLE,
        });
        res.cookies.set("token", token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "strict",
          path: "/",
          maxAge: 7 * 24 * 60 * 60,
        });
        logLoginActivity(
          eng.email,
          THIRD_PARTY_ENGINEER_ROLE,
          "SUCCESS",
          `Third-party engineer login from IP: ${ip}`,
          ip,
          userAgent,
        );
        return res;
      }

      logLoginActivity(trimmedUser, "UNKNOWN", "FAILED", "User not found", ip, userAgent);
      return NextResponse.json({ error: "User not found" }, { status: 401 });
    }

    const userRole = user.userRole || "UNKNOWN";
    const isSuperAdmin =
      String(userRole).trim().toUpperCase() === "SUPERADMIN" ||
      trimmedUser.toLowerCase() === "admin";

    const isTimeRestrictionEnabled =
      !isSuperAdmin && Number(user.login_time_restriction_enabled) === 1;
    if (isTimeRestrictionEnabled) {
      const { hour, minute } = getCurrentISTTime();
      const currentTimeMinutes = hour * 60 + minute;
      if (!isWithinLoginTimeWindow(currentTimeMinutes)) {
        logLoginActivity(
          trimmedUser,
          userRole,
          "FAILED",
          `Login attempted outside allowed hours (${LOGIN_TIME_RESTRICTION_RANGE_LABEL}). Current IST time: ${hour}:${String(minute).padStart(2, "0")}`,
          ip,
          userAgent,
        );
        return NextResponse.json(
          {
            error: `Login allowed only between ${LOGIN_TIME_RESTRICTION_RANGE_LABEL}`,
          },
          { status: 403 },
        );
      }
    }

    const dbPassword = user.password || "";

    if (dbPassword !== inputPassword) {
      logLoginActivity(trimmedUser, userRole, "FAILED", "Incorrect password", ip, userAgent);
      return NextResponse.json(
        { error: "Incorrect password" },
        { status: 401 },
      );
    }

    const isIpRestrictionEnabled = user.ip_restriction_enabled === 1;
    const allowedIpsString = user.allowed_ips || "";

    if (isIpRestrictionEnabled && allowedIpsString.trim() !== "") {
      const allowedIps = allowedIpsString.split(",").map((i) => i.trim());
      if (!allowedIps.includes(ip)) {
        logLoginActivity(
          trimmedUser,
          userRole,
          "FAILED",
          `IP restriction enforced. Attempt from unauthorized IP: ${ip}`,
          ip,
          userAgent,
        );
        return NextResponse.json(
          { error: "Login from this IP is not allowed" },
          { status: 403 },
        );
      }
    }

    const token = jwt.sign(
      {
        id: user.client_index ?? user.empId,
        username: user.username,
        role: userRole,
      },
      JWT_SECRET,
      { expiresIn: "7d" },
    );

    const res = NextResponse.json({
      message: "Login successful",
      role: userRole,
    });

    res.cookies.set("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    cacheSet(
      `user:${user.username}`,
      {
        username: user.username,
        email: user.email ?? "",
        empId: user.empId ?? null,
        userRole,
      },
      600,
    );

    logLoginActivity(
      trimmedUser,
      userRole,
      "SUCCESS",
      `Login successful from IP: ${ip}${sourceTable ? ` (${sourceTable})` : ""}`,
      ip,
      userAgent,
    );

    return res;
  } catch (error) {
    console.error("Error during login:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}