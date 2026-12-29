import { NextResponse } from "next/server";
import { withDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isDelhiGodown, pickRowColumn } from "@/lib/godownStock";
import { getSpareQrById } from "@/lib/spareQrData";

export const dynamic = "force-dynamic";

const ALLOWED_GODOWNS = new Set(["Delhi - Mundka", "Tamil_Nadu - Coimbatore"]);
const ALLOWED_ROLES = new Set(["SUPERADMIN", "ADMIN", "WAREHOUSE INCHARGE"]);

async function ensureSpareQrDataTable(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS spare_qr_data (
      id INT AUTO_INCREMENT PRIMARY KEY,
      spare_id INT NOT NULL,
      spare_number VARCHAR(100) NULL,
      spare_name VARCHAR(255) NULL,
      bom_id INT NULL,
      product_code VARCHAR(100) NOT NULL,
      product_name VARCHAR(255) NULL,
      bom_status VARCHAR(50) NULL,
      godown VARCHAR(100) NOT NULL,
      issue_qty INT NOT NULL,
      remark TEXT NULL,
      prev_total_qty INT NOT NULL DEFAULT 0,
      new_total_qty INT NOT NULL DEFAULT 0,
      prev_godown_qty INT NOT NULL DEFAULT 0,
      new_godown_qty INT NOT NULL DEFAULT 0,
      issued_by VARCHAR(100) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_spare_qr_data_spare_id (spare_id),
      INDEX idx_spare_qr_data_product_code (product_code),
      INDEX idx_spare_qr_data_created_at (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function POST(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json(
        { error: "Please login first to issue spare stock." },
        { status: 401 }
      );
    }
    const roleNorm = String(payload.role ?? "").trim().toUpperCase();
    if (!ALLOWED_ROLES.has(roleNorm)) {
      return NextResponse.json(
        { error: "Forbidden: Only Superadmin, Admin, or Warehouse Incharge can issue spare stock." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const spareId = Number(body?.spare_id);
    const bomId = body?.bom_id != null ? Number(body.bom_id) : null;
    const productCode = String(body?.product_code || "").trim();
    const productName = String(body?.product_name || "").trim();
    const bomStatus = String(body?.bom_status || "active").trim();
    const godown = String(body?.godown || "").trim();
    const issueQty = Number(body?.issue_qty);
    const remark = String(body?.remark || "").trim();
    const issuedBy = payload.username || payload.name || "Unknown";

    if (!Number.isInteger(spareId) || spareId <= 0) {
      return NextResponse.json({ error: "Invalid spare_id" }, { status: 400 });
    }
    if (!productCode) {
      return NextResponse.json(
        { error: "Please select a production machine." },
        { status: 400 }
      );
    }
    if (!ALLOWED_GODOWNS.has(godown)) {
      return NextResponse.json(
        { error: "Please select a valid godown." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(issueQty) || issueQty <= 0) {
      return NextResponse.json(
        { error: "Issue quantity must be a positive whole number." },
        { status: 400 }
      );
    }

    const isDelhi = isDelhiGodown(godown);

    const txResult = await withDbConnection(async (conn) => {
      // DDL before transaction to avoid implicit commit
      await ensureSpareQrDataTable(conn);
      await conn.beginTransaction();

      try {
        const [spareRows] = await conn.execute(
          `SELECT id, spare_number, item_name FROM spare_list WHERE id = ? LIMIT 1`,
          [spareId]
        );
        if (!spareRows?.length) {
          await conn.rollback();
          return { status: 404, error: "Spare not found." };
        }
        const spareRow = spareRows[0];

        const [summaryRows] = await conn.execute(
          `SELECT id, total_quantity, Delhi, South FROM stock_summary WHERE spare_id = ? LIMIT 1 FOR UPDATE`,
          [spareId]
        );
        if (!summaryRows?.length) {
          await conn.rollback();
          return {
            status: 400,
            error: "No stock record found for this spare.",
          };
        }

        const sum = summaryRows[0];
        const prevTotal = Number(sum.total_quantity || 0);
        const prevDelhi = pickRowColumn(sum, "Delhi");
        const prevSouth = pickRowColumn(sum, "South");
        const prevGodown = isDelhi ? prevDelhi : prevSouth;

        if (issueQty > prevGodown) {
          await conn.rollback();
          return {
            status: 400,
            error: `Insufficient stock in ${godown}. Available: ${prevGodown}`,
          };
        }
        if (issueQty > prevTotal) {
          await conn.rollback();
          return {
            status: 400,
            error: `Insufficient total stock. Available: ${prevTotal}`,
          };
        }

        const newTotal = prevTotal - issueQty;
        const newDelhi = isDelhi ? prevDelhi - issueQty : prevDelhi;
        const newSouth = !isDelhi ? prevSouth - issueQty : prevSouth;
        const newGodown = isDelhi ? newDelhi : newSouth;

        // 1) Save issue record in separate table
        const [issueInsert] = await conn.execute(
          `INSERT INTO spare_qr_data (
             spare_id, spare_number, spare_name, bom_id, product_code, product_name,
             bom_status, godown, issue_qty, remark,
             prev_total_qty, new_total_qty, prev_godown_qty, new_godown_qty, issued_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            spareId,
            spareRow.spare_number || null,
            spareRow.item_name || null,
            Number.isInteger(bomId) && bomId > 0 ? bomId : null,
            productCode,
            productName || null,
            bomStatus || null,
            godown,
            issueQty,
            remark || null,
            prevTotal,
            newTotal,
            prevGodown,
            newGodown,
            issuedBy,
          ]
        );

        // 2) Insert OUT movement in stock_list (does not overwrite latest IN storage location)
        const stockNote = remark
          ? `Issued for BOM ${productCode}${productName ? ` (${productName})` : ""}: ${remark}`
          : `Issued for BOM ${productCode}${productName ? ` (${productName})` : ""}`;

        await conn.execute(
          `INSERT INTO stock_list (
             spare_id, quantity, amount_per_unit, net_amount, note, location,
             stock_status, added_date, from_company, supporting_file, added_by,
             godown, total, delhi, south
           ) VALUES (?, ?, NULL, NULL, ?, 'Production Issue', 'OUT', CURDATE(), NULL, NULL, ?, ?, ?, ?, ?)`,
          [
            spareId,
            issueQty,
            stockNote,
            issuedBy,
            godown,
            newTotal,
            newDelhi,
            newSouth,
          ]
        );

        // 3) Deduct from stock_summary
        await conn.execute(
          `UPDATE stock_summary
           SET last_updated_quantity = ?,
               total_quantity = ?,
               Delhi = ?,
               South = ?,
               last_status = 'OUT',
               updated_at = NOW()
           WHERE spare_id = ?`,
          [issueQty, newTotal, newDelhi, newSouth, spareId]
        );

        await conn.commit();
        return { status: 200, issueId: issueInsert.insertId };
      } catch (err) {
        try {
          await conn.rollback();
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    });

    if (txResult.status !== 200) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    const updatedSpare = await getSpareQrById(spareId);
    return NextResponse.json({
      success: true,
      issue_id: txResult.issueId,
      spare: updatedSpare,
    });
  } catch (error) {
    console.error("Failed to issue spare from QR page:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to issue spare stock." },
      { status: 500 }
    );
  }
}
