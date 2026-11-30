import { recordLeadReassignHistory } from "@/lib/bulkLeadReassignHistory";
import {
  resolveSalesLeadSourceUsername,
  salesLeadSourcesDiffer,
} from "@/lib/salesLeadSourceOptions";

/** Same side effects as bulk-assign for a single sales lead reassign. */
export async function reassignSalesLeadSource(conn, { prev, customerId, newLeadSource, assignedBy }) {
  const from = String(prev?.lead_source || "").trim();
  const to = await resolveSalesLeadSourceUsername(conn, newLeadSource);
  if (!to || !salesLeadSourcesDiffer(from, to)) return false;

  const customerName =
    [prev.first_name, prev.last_name].filter(Boolean).join(" ").trim() || "—";
  const reassignNote = `Re-assigned lead from ${from || "—"} to ${to} by ${assignedBy}`;

  await conn.execute(
    `UPDATE customers
     SET
       lead_source = ?,
       assigned_to = ?,
       sales_representative = ?,
       status = 'New',
       stage = 'New',
       next_follow_date = CURDATE()
     WHERE customer_id = ?`,
    [to, assignedBy, to, customerId],
  );

  try {
    await conn.execute(
      `UPDATE TL_followups t
       INNER JOIN (
         SELECT id FROM TL_followups WHERE customer_id = ? ORDER BY created_at DESC LIMIT 1
       ) latest ON latest.id = t.id
       SET t.assigned_employee = ?`,
      [customerId, to],
    );
  } catch (err) {
    console.warn("[reassignSalesLeadSource] TL_followups update skipped:", err?.message);
  }

  await conn.execute(
    `INSERT INTO customers_followup
     (customer_id, name, contact, email, next_followup_date, followed_date, comm_mode, notes, followed_by)
     VALUES (?, ?, ?, ?, NOW(), NULL, ?, ?, ?)`,
    [
      customerId,
      customerName,
      prev.phone || "",
      prev.email || "",
      "System",
      reassignNote,
      assignedBy,
    ],
  );

  const [[followupRow]] = await conn.execute(
    `SELECT time_stamp FROM customers_followup
     WHERE customer_id = ? ORDER BY time_stamp DESC LIMIT 1`,
    [customerId],
  );
  const eventAt = followupRow?.time_stamp || new Date();

  await recordLeadReassignHistory(conn, {
    customer: prev,
    leadType: "sales",
    assignedFrom: from || null,
    assignedTo: to,
    assignedBy,
    validFrom: eventAt,
    followupTimeStamp: eventAt,
    source: "live",
  });

  return true;
}