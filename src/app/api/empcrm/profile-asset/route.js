import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { join } from "path";
import { existsSync } from "fs";
import { getSessionPayload } from "@/lib/auth";
import { getDbConnection } from "@/lib/db";
import { isHrEmployeeCrmRole } from "@/lib/hrEmployeeCrmAccess";
import { isJwtAccountingRole, normalizeRoleKey } from "@/lib/roleKeyUtils";
import { userHasModuleKey } from "@/lib/userModuleAccessServer";

function isEmpcrmProfileViewer(session) {
  if (!session?.role) return false;
  const r = String(session.role).trim();
  return ["SUPERADMIN", "HR HEAD", "HR", "HR Executive", "JUNIOR HR EXECUTIVE", "HR RECRUITER"].some((a) => a.toLowerCase() === r.toLowerCase());
}

/** path segments under public/ — must start with employee_profiles */
function isSafeRelativePath(segments) {
  if (!segments.length || segments[0] !== "employee_profiles") return false;
  for (const s of segments) {
    if (!s || s.includes("..") || s.includes("/") || s.includes("\\")) return false;
  }
  return true;
}

/**
 * Resolve the employee_profiles.username that belongs to the current session user.
 * Mirrors the fallback logic used by /api/empcrm/profile (which successfully loads
 * the current user's profile) so the same identifiers work for asset access.
 */
async function resolveOwnedProfileUsername(session) {
  const sessionUser = String(session?.username || "").trim();
  const sessionId = session?.id != null ? String(session.id).trim() : "";
  const sessionEmpId = session?.empId != null ? String(session.empId).trim() : "";

  if (!sessionUser && !sessionId && !sessionEmpId) return null;

  let conn;
  try {
    conn = await getDbConnection();

    const attempts = [];
    if (sessionUser) {
      attempts.push(["username", sessionUser]);
      attempts.push(["email", sessionUser]);
    }
    if (sessionEmpId) {
      attempts.push(["employee_code", sessionEmpId]);
      attempts.push(["empId", sessionEmpId]);
    }
    if (sessionId) {
      attempts.push(["employee_code", sessionId]);
      attempts.push(["empId", sessionId]);
    }

    for (const [column, value] of attempts) {
      try {
        const [rows] = await conn.execute(
          `SELECT username FROM employee_profiles WHERE ${column} = ? LIMIT 1`,
          [value],
        );
        if (rows[0]?.username) return String(rows[0].username);
      } catch {
        /* column may not exist in this DB — skip */
      }
    }

    // Fallback: try emplist/rep_list to gather more identifiers (full_name, empId, email).
    const extras = new Set();
    try {
      const [empRows] = await conn.execute(
        `SELECT * FROM emplist WHERE LOWER(username) = LOWER(?) LIMIT 1`,
        [sessionUser],
      );
      const r = empRows[0];
      if (r) [r.empId, r.client_index, r.id, r.email, r.name, r.full_name].filter(Boolean).forEach((v) => extras.add(String(v)));
    } catch {}
    try {
      const [repRows] = await conn.execute(
        `SELECT * FROM rep_list WHERE LOWER(username) = LOWER(?) LIMIT 1`,
        [sessionUser],
      );
      const r = repRows[0];
      if (r) [r.empId, r.client_index, r.id, r.email, r.name, r.full_name].filter(Boolean).forEach((v) => extras.add(String(v)));
    } catch {}

    for (const ident of extras) {
      for (const column of ["username", "full_name", "email", "employee_code", "empId"]) {
        try {
          const [rows] = await conn.execute(
            `SELECT username FROM employee_profiles WHERE ${column} = ? LIMIT 1`,
            [ident],
          );
          if (rows[0]?.username) return String(rows[0].username);
        } catch {}
      }
    }
  } catch (e) {
    console.error("[profile-asset] resolveOwnedProfileUsername failed:", e?.message || e);
  } finally {
    try { conn?.release(); } catch {}
  }
  return null;
}

/** HR / accountants with Profile Management (or Employee Documents) may view any employee asset. */
async function canViewAnyEmployeeProfileAssets(session) {
  if (!session) return false;
  if (isEmpcrmProfileViewer(session)) return true;
  if (isHrEmployeeCrmRole(session.role)) return true;
  const roleKey = normalizeRoleKey(session.role);
  if (roleKey === "ADMIN" || roleKey === "DIRECTOR") return true;
  if (isJwtAccountingRole(session.role)) return true;
  return (
    (await userHasModuleKey(session.username, session.role, "admin-crm-profile")) ||
    (await userHasModuleKey(session.username, session.role, "admin-crm-documents"))
  );
}

async function canAccess(session, segments) {
  if (!session) return false;
  if (await canViewAnyEmployeeProfileAssets(session)) return true;
  const ownerSeg = segments[1];
  if (!ownerSeg) return false;
  const owner = decodeURIComponent(ownerSeg).trim().toLowerCase();
  const u = String(session.username || "").trim().toLowerCase();
  if (u && owner === u) return true;

  const ownedUsername = await resolveOwnedProfileUsername(session);
  console.log("[profile-asset] access check", {
    owner,
    sessionUsername: u,
    sessionId: session?.id,
    sessionEmpId: session?.empId,
    resolvedOwnedUsername: ownedUsername,
    match: !!ownedUsername && ownedUsername.trim().toLowerCase() === owner,
  });
  return !!ownedUsername && ownedUsername.trim().toLowerCase() === owner;
}

const mimeMap = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
};

export async function GET(request) {
  try {
    const session = await getSessionPayload();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    let raw = searchParams.get("path") || "";
    raw = raw.trim().replace(/^\/+/, "");
    if (!raw) {
      return NextResponse.json({ error: "path required" }, { status: 400 });
    }

    const segments = [];
    for (const s of raw.split("/").filter(Boolean)) {
      try {
        segments.push(decodeURIComponent(s));
      } catch {
        segments.push(s);
      }
    }
    if (!isSafeRelativePath(segments)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!(await canAccess(session, segments))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const fullPath = join(process.cwd(), "public", ...segments);
    if (!existsSync(fullPath)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const buffer = await readFile(fullPath);
    const ext = segments[segments.length - 1].split(".").pop()?.toLowerCase() || "";
    const contentType = mimeMap[ext] || "application/octet-stream";
    const filename = segments[segments.length - 1];

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    console.error("[profile-asset]", e?.message || e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
