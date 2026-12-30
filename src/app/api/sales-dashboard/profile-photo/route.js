import { NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { getSessionPayload } from "@/lib/auth";
import { getDbConnection } from "@/lib/db";

export const dynamic = "force-dynamic";

const ALLOWED_MIME = new Map([
  ["image/jpeg", ".jpg"],
  ["image/jpg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

function safeFolderSegment(value) {
  return String(value || "user")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\.\.+/g, "_")
    .trim()
    .slice(0, 120) || "user";
}

export async function POST(request) {
  try {
    const session = await getSessionPayload();
    if (!session?.username) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("photo");

    if (!file || typeof file.arrayBuffer !== "function" || file.size === 0) {
      return NextResponse.json(
        { success: false, error: "Please select an image file." },
        { status: 400 }
      );
    }

    const ext = ALLOWED_MIME.get(String(file.type || "").toLowerCase());
    if (!ext) {
      return NextResponse.json(
        {
          success: false,
          error: "Only JPG, PNG, WEBP, or GIF images are allowed.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { success: false, error: "Image size must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const conn = await getDbConnection();
    const username = String(session.username).trim();

    // Find matching employee_profiles row (username first, then empId/email fallback)
    let profileRow = null;
    const [byUser] = await conn.execute(
      `SELECT id, username, empId FROM employee_profiles WHERE LOWER(username) = LOWER(?) LIMIT 1`,
      [username]
    );
    if (byUser?.length) {
      profileRow = byUser[0];
    } else {
      const [userMeta] = await conn.execute(
        `SELECT empId, email FROM rep_list WHERE LOWER(username) = LOWER(?)
         UNION
         SELECT empId, email FROM emplist WHERE LOWER(username) = LOWER(?)
         LIMIT 1`,
        [username, username]
      );
      const empId = userMeta?.[0]?.empId;
      const email = userMeta?.[0]?.email;
      if (empId) {
        const [byEmpId] = await conn.execute(
          `SELECT id, username, empId FROM employee_profiles WHERE empId = ? LIMIT 1`,
          [empId]
        );
        if (byEmpId?.length) profileRow = byEmpId[0];
      }
      if (!profileRow && email) {
        const [byEmail] = await conn.execute(
          `SELECT id, username, empId FROM employee_profiles WHERE LOWER(email) = LOWER(?) LIMIT 1`,
          [email]
        );
        if (byEmail?.length) profileRow = byEmail[0];
      }
    }

    const folderOwner = safeFolderSegment(profileRow?.username || username);
    const fileName = `profile_photo_${Date.now()}${ext}`;
    const relPath = `employee_profiles/${folderOwner}/${fileName}`;
    const dbPath = `/${relPath}`;

    const uploadDir = path.join(
      process.cwd(),
      "public",
      "employee_profiles",
      folderOwner
    );
    await mkdir(uploadDir, { recursive: true });
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(uploadDir, fileName), buffer);

    if (profileRow?.id) {
      await conn.execute(
        `UPDATE employee_profiles
         SET profile_photo = ?, updated_profile_photo = ?
         WHERE id = ?`,
        [dbPath, dbPath, profileRow.id]
      );
    } else {
      await conn.execute(
        `UPDATE employee_profiles
         SET profile_photo = ?, updated_profile_photo = ?
         WHERE LOWER(username) = LOWER(?)`,
        [dbPath, dbPath, username]
      );
    }

    const photoUrl = `/api/empcrm/profile-asset?path=${encodeURIComponent(relPath)}`;

    return NextResponse.json({
      success: true,
      rawPath: dbPath,
      photoUrl,
    });
  } catch (error) {
    console.error("[sales-dashboard/profile-photo] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to upload profile photo." },
      { status: 500 }
    );
  }
}
