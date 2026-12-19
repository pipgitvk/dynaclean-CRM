import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDbConnection } from "@/lib/db";
import { jwtVerify } from "jose";
import {
  cloneClientExpenseFromTemplate,
  deleteDedicatedExpenseForStatement,
  applyExpenseAllocation,
  applyClientExpenseRemark,
  ensureStatementExpenseRemarkColumn,
} from "@/lib/statementClientExpenseLink";
import { revalidateClientExpensePages } from "@/lib/revalidateClientExpensePages";
import { resetMysqlAutoIncrementIfEmpty } from "@/lib/resetMysqlAutoIncrementIfEmpty";
import {
  deriveStatementInvoiceStatus,
  parseLinkedPurchaseTokens,
} from "@/lib/statementLinkedPurchases";

// Helper function to update product_stock_request linked_statement_ids
async function updateProductStockRequestLinks(conn, purchaseId, statementId, action) {
  try {
    // First, check if there's a table column for linked_statement_ids
    try {
      await conn.execute("SELECT linked_statement_ids FROM product_stock_request LIMIT 1");
    } catch (_) {
      try {
        await conn.execute("ALTER TABLE product_stock_request ADD COLUMN linked_statement_ids TEXT NULL");
      } catch (__) {
        console.warn("Could not add linked_statement_ids column to product_stock_request");
        return;
      }
    }

    // Get trans_id for this statement
    const [stmtRows] = await conn.execute(
      "SELECT trans_id FROM statements WHERE id = ?",
      [statementId]
    );

    if (stmtRows.length === 0) {
      console.warn(`No statement found with id ${statementId}`);
      return;
    }

    const transId = stmtRows[0].trans_id;

    // Get current linked statement trans_ids from product_stock_request
    const [rows] = await conn.execute(
      "SELECT linked_statement_ids FROM product_stock_request WHERE id = ?",
      [purchaseId]
    );

    if (rows.length === 0) {
      console.warn(`No product_stock_request found with id ${purchaseId}`);
      return;
    }

    let currentTransIds = [];
    try {
      const raw = rows[0]?.linked_statement_ids;
      if (raw) {
        currentTransIds = JSON.parse(raw);
      }
    } catch (e) {
      console.warn("Invalid JSON in linked_statement_ids, resetting to empty array");
      currentTransIds = [];
    }

    // Update the array based on action
    if (action === "link") {
      if (!currentTransIds.includes(transId)) {
        currentTransIds.push(transId);
      }
    } else if (action === "unlink") {
      currentTransIds = currentTransIds.filter(id => id !== transId);
    }

    // Update the database
    const newLinkedIds = currentTransIds.length > 0 ? JSON.stringify(currentTransIds) : null;
    await conn.execute(
      "UPDATE product_stock_request SET linked_statement_ids = ? WHERE id = ?",
      [newLinkedIds, purchaseId]
    );

    console.log(`Updated product_stock_request ${purchaseId} linked_statement_ids (trans_ids):`, currentTransIds);
  } catch (error) {
    console.error("Error updating product_stock_request links:", error);
    // Don't throw error to prevent main transaction rollback
  }
}

export async function GET(req, { params }) {
  try {
    const token = req.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));

    const { id } = await params;
    const conn = await getDbConnection();
    // Ensure invoice_status column exists
    try {
      await conn.execute("SELECT invoice_status FROM statements LIMIT 1");
    } catch (_) {
      try {
        await conn.execute("ALTER TABLE statements ADD COLUMN invoice_status VARCHAR(50) NULL");
      } catch (__) {}
    }
    try {
      await conn.execute("SELECT expense_allocation FROM statements LIMIT 1");
    } catch (_) {
      try {
        await conn.execute(
          "ALTER TABLE statements ADD COLUMN expense_allocation TEXT NULL AFTER client_expense_id",
        );
      } catch (__) {}
    }
    try {
      await conn.execute("SELECT linked_purchase_ids FROM statements LIMIT 1");
    } catch (_) {
      try {
        await conn.execute("ALTER TABLE statements ADD COLUMN linked_purchase_ids TEXT NULL");
      } catch (__) {}
    }
    // Ensure failed_transaction_id column exists
    try {
      await conn.execute("SELECT failed_transaction_id FROM statements LIMIT 1");
    } catch (_) {
      try {
        await conn.execute("ALTER TABLE statements ADD COLUMN failed_transaction_id INT UNSIGNED NULL");
      } catch (__) {}
    }
    // Ensure cancelled_transaction_id column exists
    try {
      await conn.execute("SELECT cancelled_transaction_id FROM statements LIMIT 1");
    } catch (_) {
      try {
        await conn.execute("ALTER TABLE statements ADD COLUMN cancelled_transaction_id INT UNSIGNED NULL");
      } catch (__) {}
    }
    await ensureStatementExpenseRemarkColumn(conn);
    const [rows] = await conn.execute(
      `SELECT id, trans_id, date, txn_dated_deb, txn_posted_date, cheq_no, description, type, amount, client_expense_id, expense_remark, invoice_number, invoice_status, expense_allocation, linked_purchase_ids, dd_id, linked_module_type, linked_module_id, failed_transaction_id, cancelled_transaction_id, created_at
       FROM statements WHERE id = ?`,
      [id]
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Statement not found" }, { status: 404 });
    }

    return NextResponse.json(rows[0]);
  } catch (err) {
    console.error("[statements-api] GET error:", err?.message || err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function PUT(req, { params }) {
  try {
    const token = req.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));

    const { id } = await params;
    const data = await req.json();
    const {
      trans_id,
      date,
      txn_dated_deb,
      txn_posted_date,
      cheq_no,
      description,
      type,
      amount,
      client_expense_id,
      expense_allocation,
      expense_remark,
    } = data;

    const expenseRemarkVal =
      expense_remark != null && String(expense_remark).trim() !== ""
        ? String(expense_remark).trim()
        : null;

    let expenseAllocationJson = null;
    const allocObj =
      expense_allocation != null && typeof expense_allocation === "object"
        ? {
            includeHead: expense_allocation.includeHead !== false,
            includeSubs: Array.isArray(expense_allocation.includeSubs)
              ? expense_allocation.includeSubs.map((entry) => {
                  if (entry && typeof entry === "object" && !Array.isArray(entry)) {
                    const label = String(entry.label ?? entry.sub_head ?? "").trim();
                    if (!label) return null;
                    return {
                      label,
                      headId:
                        entry.headId != null && String(entry.headId).trim() !== ""
                          ? String(entry.headId).trim()
                          : null,
                      headLabel:
                        entry.headLabel != null && String(entry.headLabel).trim() !== ""
                          ? String(entry.headLabel).trim()
                          : null,
                    };
                  }
                  const label = String(entry ?? "").trim();
                  if (!label) return null;
                  return { label, headId: null, headLabel: null };
                }).filter(Boolean)
              : [],
            headLabel:
              expense_allocation.headLabel != null &&
              String(expense_allocation.headLabel).trim() !== ""
                ? String(expense_allocation.headLabel).trim()
                : null,
          }
        : null;
    if (allocObj != null) {
      expenseAllocationJson = JSON.stringify(allocObj);
    }

    if (!trans_id || !date || !type || amount == null || amount === "") {
      return NextResponse.json(
        { error: "trans_id, date, type, and amount are required" },
        { status: 400 }
      );
    }

    const pool = await getDbConnection();
    try {
      await pool.execute("SELECT expense_allocation FROM statements LIMIT 1");
    } catch (_) {
      try {
        await pool.execute(
          "ALTER TABLE statements ADD COLUMN expense_allocation TEXT NULL AFTER client_expense_id",
        );
      } catch (__) {}
    }
    const conn = await pool.getConnection();
    const [existing] = await conn.execute(
      "SELECT id FROM statements WHERE trans_id = ? AND id != ?",
      [trans_id, id]
    );
    if (existing.length > 0) {
      conn.release();
      return NextResponse.json(
        { error: "Trans ID already exists. Please use a unique Trans ID." },
        { status: 400 }
      );
    }
    const expenseIdVal = client_expense_id ? Number(client_expense_id) : null;
    const newAmt = Number(amount) || 0;
    const revalidateExpenseIds = new Set();

    try {
      await conn.beginTransaction();
      await ensureStatementExpenseRemarkColumn(conn);
      try {
        await conn.execute("SELECT linked_purchase_ids FROM statements LIMIT 1");
      } catch (_) {
        try {
          await conn.execute("ALTER TABLE statements ADD COLUMN linked_purchase_ids TEXT NULL");
        } catch (__) {}
      }
      try {
        await conn.execute("SELECT invoice_status FROM statements LIMIT 1");
      } catch (_) {
        try {
          await conn.execute("ALTER TABLE statements ADD COLUMN invoice_status VARCHAR(50) NULL");
        } catch (__) {}
      }
      const [prevRows] = await conn.execute(
        `SELECT client_expense_id, trans_id, linked_purchase_ids, failed_transaction_id, cancelled_transaction_id FROM statements WHERE id = ?`,
        [id],
      );
      const prev = prevRows?.[0];
      if (!prev) {
        await conn.rollback();
        return NextResponse.json({ error: "Statement not found" }, { status: 404 });
      }

      // Block expense update if statement is already Failed or Cancelled
      const isFailed = prev.failed_transaction_id != null && String(prev.failed_transaction_id).trim() !== "" && String(prev.failed_transaction_id) !== "0";
      const isCancelled = prev.cancelled_transaction_id != null && String(prev.cancelled_transaction_id).trim() !== "" && String(prev.cancelled_transaction_id) !== "0";
      if (isFailed || isCancelled) {
        await conn.rollback();
        return NextResponse.json(
          { error: `Cannot update expense: statement is already marked as ${isFailed ? "Failed" : "Cancelled"}.` },
          { status: 400 }
        );
      }

      const prevEid =
        prev.client_expense_id != null ? Number(prev.client_expense_id) : null;
      const prevTransId = String(prev.trans_id ?? "").trim();
      const formEid =
        expenseIdVal != null && Number.isFinite(expenseIdVal) && expenseIdVal >= 1
          ? expenseIdVal
          : null;

      const sameLink =
        formEid != null && prevEid != null && Number(formEid) === Number(prevEid);

      if (sameLink) {
        const nextInvoiceStatus = deriveStatementInvoiceStatus(
          prev?.linked_purchase_ids,
          formEid,
        );
        const [result] = await conn.execute(
          `UPDATE statements SET
        trans_id = ?, date = ?, txn_dated_deb = ?, txn_posted_date = ?, cheq_no = ?,
        description = ?, type = ?, amount = ?, client_expense_id = ?, expense_remark = ?, expense_allocation = ?, invoice_status = ?
       WHERE id = ?`,
          [
            trans_id,
            date,
            txn_dated_deb || null,
            txn_posted_date || null,
            cheq_no || null,
            description || null,
            type,
            newAmt,
            formEid,
            expenseRemarkVal,
            expenseAllocationJson,
            nextInvoiceStatus,
            id,
          ],
        );
        if (result.affectedRows === 0) {
          await conn.rollback();
          return NextResponse.json({ error: "Statement not found" }, { status: 404 });
        }
        await conn.execute(
          `UPDATE client_expenses SET amount = ROUND(?, 2), transaction_id = ? WHERE id = ?`,
          [newAmt, trans_id, formEid],
        );
        await applyClientExpenseRemark(conn, formEid, expenseRemarkVal);
        if (allocObj != null) {
          await applyExpenseAllocation(conn, formEid, allocObj, null);
        }
        revalidateExpenseIds.add(formEid);
      } else {
        if (prevEid != null && Number.isFinite(prevEid) && prevEid >= 1) {
          revalidateExpenseIds.add(prevEid);
          await deleteDedicatedExpenseForStatement(conn, prevEid, prevTransId);
        }

        let finalExpenseId = null;
        if (formEid != null) {
          // If user picked an already-dedicated expense for this statement (txn matches),
          // reuse it instead of creating yet another clone.
          const [ceRows] = await conn.execute(
            `SELECT id, transaction_id FROM client_expenses WHERE id = ?`,
            [formEid],
          );
          const ce = ceRows?.[0];
          const ceTxn = String(ce?.transaction_id ?? "").trim();
          if (ce && ceTxn === String(trans_id ?? "").trim()) {
            finalExpenseId = Number(ce.id);
            await conn.execute(
              `UPDATE client_expenses SET amount = ROUND(?, 2), transaction_id = ? WHERE id = ?`,
              [newAmt, trans_id, finalExpenseId],
            );
            await applyClientExpenseRemark(conn, finalExpenseId, expenseRemarkVal);
            if (allocObj != null) {
              await applyExpenseAllocation(conn, finalExpenseId, allocObj, null);
            }
          } else {
            finalExpenseId = await cloneClientExpenseFromTemplate(conn, formEid, {
              amount: newAmt,
              transId: trans_id,
              remark: expenseRemarkVal,
              allocation: allocObj || undefined,
            });
          }
          if (finalExpenseId != null) {
            revalidateExpenseIds.add(formEid);
            revalidateExpenseIds.add(finalExpenseId);
          }
        }

        const nextInvoiceStatus = deriveStatementInvoiceStatus(
          prev?.linked_purchase_ids,
          finalExpenseId,
        );
        const [result] = await conn.execute(
          `UPDATE statements SET
        trans_id = ?, date = ?, txn_dated_deb = ?, txn_posted_date = ?, cheq_no = ?,
        description = ?, type = ?, amount = ?, client_expense_id = ?, expense_remark = ?, expense_allocation = ?, invoice_status = ?
       WHERE id = ?`,
          [
            trans_id,
            date,
            txn_dated_deb || null,
            txn_posted_date || null,
            cheq_no || null,
            description || null,
            type,
            newAmt,
            finalExpenseId,
            expenseRemarkVal,
            expenseAllocationJson,
            nextInvoiceStatus,
            id,
          ],
        );
        if (result.affectedRows === 0) {
          await conn.rollback();
          return NextResponse.json({ error: "Statement not found" }, { status: 404 });
        }
        if (finalExpenseId != null) {
          await applyClientExpenseRemark(conn, finalExpenseId, expenseRemarkVal);
        }
      }

      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    revalidateClientExpensePages([...revalidateExpenseIds]);
    try {
      revalidatePath("/admin-dashboard/statements");
    } catch (_) {}

    const poolAfter = await getDbConnection();
    const connReset = await poolAfter.getConnection();
    try {
      await resetMysqlAutoIncrementIfEmpty(connReset, "client_expenses");
    } finally {
      connReset.release();
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "Trans ID already exists. Please use a unique Trans ID." },
        { status: 400 }
      );
    }
    console.error("[statements-api] PUT error:", err?.message || err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function PATCH(req, { params }) {
  try {
    const token = req.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    
    // Check if this is a linked_keys update (for assets)
    const linkedKeysRaw = body?.linked_keys;
    const linkedModuleType = body?.linked_module_type; // 'Assets', 'Invoice', etc
    const linkedModuleId = body?.linked_module_id; // asset_id, invoice_id, etc
    
    if (linkedKeysRaw !== undefined || linkedModuleType !== undefined) {
      const pool = await getDbConnection();
      try {
        await pool.execute("SELECT linked_keys FROM statements LIMIT 1");
      } catch (_) {
        try {
          await pool.execute("ALTER TABLE statements ADD COLUMN linked_keys TEXT NULL");
        } catch (__) {}
      }
      try {
        await pool.execute("SELECT linked_module_type FROM statements LIMIT 1");
      } catch (_) {
        try {
          await pool.execute("ALTER TABLE statements ADD COLUMN linked_module_type ENUM('Invoice', 'Purchases', 'DD', 'Expense', 'Assets') NULL");
        } catch (__) {}
      }
      try {
        await pool.execute("SELECT linked_module_id FROM statements LIMIT 1");
      } catch (_) {
        try {
          await pool.execute("ALTER TABLE statements ADD COLUMN linked_module_id INT UNSIGNED NULL");
        } catch (__) {}
      }

      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.execute(
          "UPDATE statements SET linked_keys = ?, linked_module_type = ?, linked_module_id = ? WHERE id = ?",
          [linkedKeysRaw || null, linkedModuleType || null, linkedModuleId || null, id]
        );
        await conn.commit();
        return NextResponse.json({ success: true });
      } catch (e) {
        await conn.rollback();
        throw e;
      } finally {
        conn.release();
      }
    }
    
    // Check if this is a DD linking request
    const ddId = body?.dd_id;
    const invoiceStatus = body?.invoice_status;
    const ddAction = body?.dd_action;
    
    if (ddId != null || invoiceStatus === 'Linked to DD' || invoiceStatus === 'DD Management Linked' || ddAction === 'unlink') {
      // Handle DD linking
      const pool = await getDbConnection();
      try {
        await pool.execute("SELECT dd_id FROM statements LIMIT 1");
      } catch (_) {
        try {
          await pool.execute("ALTER TABLE statements ADD COLUMN dd_id INT NULL");
        } catch (__) {}
      }
      try {
        await pool.execute("SELECT invoice_status FROM statements LIMIT 1");
      } catch (_) {
        try {
          await pool.execute("ALTER TABLE statements ADD COLUMN invoice_status VARCHAR(50) NULL");
        } catch (__) {}
      }

      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        
        await conn.execute(
          "UPDATE statements SET dd_id = ?, invoice_status = ? WHERE id = ?",
          [ddId || null, invoiceStatus || null, id]
        );
        
        await conn.commit();
        return NextResponse.json({ success: true });
      } catch (e) {
        await conn.rollback();
        throw e;
      } finally {
        conn.release();
      }
    }
    
    // Original purchase linking logic
    const purchaseIdRaw = body?.purchase_id ?? body?.purchaseId;
    const purchaseTypeRaw = body?.purchase_type ?? body?.purchaseType;
    const action = body?.action || "link"; // "link" or "unlink"
    const purchaseId = Number(purchaseIdRaw);
    if (!Number.isFinite(purchaseId) || purchaseId <= 0) {
      return NextResponse.json({ error: "purchase_id is required" }, { status: 400 });
    }
    const normalizePurchaseType = (val) => {
      const s = String(val ?? "").trim().toUpperCase();
      if (!s) return "PP";
      if (s === "PP" || s === "PRODUCT") return "PP";
      if (s === "PS" || s === "SP" || s === "SPARE") return "PS";
      return "PP";
    };
    const purchaseType = normalizePurchaseType(purchaseTypeRaw);

    const pool = await getDbConnection();
    try {
      await pool.execute("SELECT invoice_status FROM statements LIMIT 1");
    } catch (_) {
      try {
        await pool.execute("ALTER TABLE statements ADD COLUMN invoice_status VARCHAR(50) NULL");
      } catch (__) {}
    }
    try {
      await pool.execute("SELECT linked_purchase_ids FROM statements LIMIT 1");
    } catch (_) {
      try {
        await pool.execute("ALTER TABLE statements ADD COLUMN linked_purchase_ids TEXT NULL");
      } catch (__) {}
    }

    const conn = await pool.getConnection();
    let committed = false;
    try {
      await conn.beginTransaction();
      const [rows] = await conn.execute(
        "SELECT linked_purchase_ids FROM statements WHERE id = ?",
        [id],
      );
      if (!Array.isArray(rows) || rows.length === 0) {
        await conn.rollback();
        return NextResponse.json({ error: "Statement not found" }, { status: 404 });
      }

      let currentTokens = parseLinkedPurchaseTokens(rows[0]?.linked_purchase_ids);
      const token = `${purchaseType}${purchaseId}`;

      if (action === "link") {
        if (!currentTokens.includes(token)) {
          currentTokens.push(token);
        }
      } else if (action === "unlink") {
        currentTokens = currentTokens.filter((t) => t !== token);
      }

      const nextLinkedIds = currentTokens.length > 0 ? JSON.stringify(currentTokens) : null;
      const nextStatus = (currentTokens.length > 0) ? "Settled" : "Unsettled";

      await conn.execute(
        "UPDATE statements SET linked_purchase_ids = ?, invoice_status = ? WHERE id = ?",
        [nextLinkedIds, nextStatus, id],
      );

      // Update product_stock_request table as well
      await updateProductStockRequestLinks(conn, purchaseId, id, action);

      await conn.commit();
      committed = true;
      return NextResponse.json({ success: true, linked_purchase_ids: currentTokens });
    } finally {
      if (!committed) {
        try {
          await conn.rollback();
        } catch (_) {}
      }
      conn.release();
    }
  } catch (err) {
    console.error("[statements-api] PATCH error:", err?.message || err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const token = req.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));

    const { id } = await params;
    const pool = await getDbConnection();
    const conn = await pool.getConnection();
    let expenseIdToRevalidate = null;
    try {
      await conn.beginTransaction();
      const [prevRows] = await conn.execute(
        `SELECT client_expense_id, trans_id FROM statements WHERE id = ?`,
        [id],
      );
      const prev = prevRows?.[0];
      const eid = prev?.client_expense_id != null ? Number(prev.client_expense_id) : null;
      const prevTransId = String(prev?.trans_id ?? "").trim();
      if (eid && Number.isFinite(eid) && eid >= 1) {
        expenseIdToRevalidate = eid;
        await deleteDedicatedExpenseForStatement(conn, eid, prevTransId);
      }
      const [result] = await conn.execute("DELETE FROM statements WHERE id = ?", [id]);

      if (result.affectedRows === 0) {
        await conn.rollback();
        return NextResponse.json({ error: "Statement not found" }, { status: 404 });
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    revalidateClientExpensePages(
      expenseIdToRevalidate != null ? [expenseIdToRevalidate] : [],
    );

    const conn2 = await pool.getConnection();
    try {
      await resetMysqlAutoIncrementIfEmpty(conn2, "statements");
      await resetMysqlAutoIncrementIfEmpty(conn2, "client_expenses");
    } finally {
      conn2.release();
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[statements-api] DELETE error:", err?.message || err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
