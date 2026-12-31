import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEmailList(raw) {
  const parts = Array.isArray(raw)
    ? raw
    : String(raw || "").split(/[,;\n]+/);

  const seen = new Set();
  const list = [];
  for (const part of parts) {
    const email = String(part || "").trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(email);
  }
  return list;
}

export async function POST(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const customerId = String(body?.customerId || "").trim();
    if (!customerId) {
      return NextResponse.json(
        { success: false, error: "Customer ID is required." },
        { status: 400 }
      );
    }

    const incomingEmails = parseEmailList(body?.emails ?? body?.email ?? "");
    for (const email of incomingEmails) {
      if (!EMAIL_REGEX.test(email)) {
        return NextResponse.json(
          { success: false, error: `Invalid email address: ${email}` },
          { status: 400 }
        );
      }
    }

    const conn = await getDbConnection();

    // Ensure customers.email can store multiple emails without truncation
    const [cols] = await conn.execute(
      `SHOW COLUMNS FROM customers LIKE 'email'`
    );
    if (cols?.[0]?.Type && /^varchar/i.test(String(cols[0].Type))) {
      await conn.execute(`ALTER TABLE customers MODIFY COLUMN email TEXT NULL`);
    }

    // Preserve all existing saved emails (add-only, no removals allowed)
    const [existingRows] = await conn.execute(
      `SELECT email FROM customers WHERE customer_id = ? LIMIT 1`,
      [customerId]
    );
    const existingEmails = parseEmailList(existingRows?.[0]?.email || "");
    const emails = parseEmailList([...existingEmails, ...incomingEmails]);
    const joined = emails.join(", ");

    await conn.execute(`UPDATE customers SET email = ? WHERE customer_id = ?`, [
      joined,
      customerId,
    ]);

    return NextResponse.json({
      success: true,
      email: joined,
      emails,
    });
  } catch (err) {
    console.error("[customer/update-email] error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save emails." },
      { status: 500 }
    );
  }
}
