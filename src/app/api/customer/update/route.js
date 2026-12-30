import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { updateCustomerNotesLanguage } from "@/lib/customerFollowupNotesLanguage";
import { recordCustomerTagHistory } from "@/lib/customerTagHistory";

export async function POST(req) {
  try {
    const body = await req.json();
    const {
      customer_id,
      first_name,
      company,
      email,
      tags,
      status,
      gstin,
      stage,
      address,
      notes_language,
    } = body;

    if (!customer_id) {
      return NextResponse.json({ error: "Missing customer_id" }, { status: 400 });
    }

    const session = await getSessionPayload();
    const changedBy = session?.username || null;
    const conn = await getDbConnection();

    const [prevRows] = await conn.execute(
      `SELECT tags FROM customers WHERE customer_id = ? LIMIT 1`,
      [customer_id],
    );
    const previousTags = prevRows[0]?.tags ?? null;

    await conn.execute(
      `UPDATE customers SET first_name=?, company=?, email=?, tags=?, status=?, gstin=?, stage=?, address=? WHERE customer_id=?`,
      [first_name, company, email, tags, status, gstin ?? null, stage, address, customer_id],
    );

    if (tags !== undefined) {
      await recordCustomerTagHistory(conn, {
        customerId: customer_id,
        newTagsRaw: tags,
        previousTagsRaw: previousTags,
        changedBy,
        source: "edit_customer",
      });
    }

    if (notes_language !== undefined) {
      await updateCustomerNotesLanguage(conn, customer_id, notes_language);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Update failed:", err);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
