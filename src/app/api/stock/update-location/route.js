import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { logProductStockEdit } from "@/lib/productStockEditHistory";

export async function POST(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { type, code, location } = await req.json();

    if (!type || !code || typeof location !== "string") {
      return NextResponse.json({ error: "type, code and location are required" }, { status: 400 });
    }

    const conn = await getDbConnection();

    if (type === "product") {
      let itemName = null;
      let oldLocation = null;
      try {
        const [[prod]] = await conn.execute(
          `SELECT item_name FROM products_list WHERE item_code = ? LIMIT 1`,
          [code]
        );
        itemName = prod?.item_name || null;
        const [[stock]] = await conn.execute(
          `SELECT location FROM product_stock
           WHERE product_code = ? AND stock_status = 'IN'
           ORDER BY updated_at DESC LIMIT 1`,
          [code]
        );
        oldLocation = stock?.location ?? null;
      } catch (readErr) {
        console.warn("Failed to read current location for history:", readErr.message);
      }

      await conn.execute(
        `UPDATE product_stock
         SET location = ?
         WHERE id = (
           SELECT id FROM (
             SELECT id
             FROM product_stock
             WHERE product_code = ? AND stock_status = 'IN'
             ORDER BY updated_at DESC
             LIMIT 1
           ) as sub
         )`,
        [location, code]
      );

      const oldStr = oldLocation === null || oldLocation === undefined || oldLocation === ""
        ? "-"
        : String(oldLocation);
      if (oldStr !== String(location)) {
        await logProductStockEdit(conn, {
          productCode: code,
          itemName,
          editedBy: payload.username || "Unknown",
          description: `Location: ${oldStr} → ${location || "-"}`,
        });
      }
    } else if (type === "spare") {
      await conn.execute(
        `UPDATE stock_list
         SET location = ?
         WHERE id = (
           SELECT id FROM (
             SELECT id
             FROM stock_list
             WHERE spare_id = ? AND stock_status = 'IN'
             ORDER BY created_at DESC
             LIMIT 1
           ) as sub
         )`,
        [location, code]
      );
    } else {
      return NextResponse.json({ error: "Invalid type" }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Update storage location error:", e);
    return NextResponse.json({ success: false, error: e.message }, { status: 500 });
  }
}
