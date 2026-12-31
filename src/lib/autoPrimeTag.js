/**
 * Automatically assigns the "Prime" tag to a customer once they have
 * 3 or more valid (non-cancelled, non-rejected) distinct orders in `neworder`.
 */
export async function getValidNewOrderCount(conn, customerId) {
  const cid = Number(customerId);
  if (!Number.isFinite(cid) || cid <= 0) return 0;

  const [rows] = await conn.execute(
    `SELECT COUNT(DISTINCT no.order_id) AS cnt
     FROM neworder no
     LEFT JOIN quotations_records qr ON no.quote_number = qr.quote_number
     WHERE (no.customer_id = ? OR qr.customer_id = ?)
       AND COALESCE(no.is_cancelled, 0) = 0
       AND (no.approval_status IS NULL OR no.approval_status <> 'rejected')`,
    [cid, cid]
  );

  return Number(rows?.[0]?.cnt || 0);
}

function appendPrimeTag(rawTags) {
  const cleaned = String(rawTags || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const alreadyHasPrime = cleaned.some((t) => t.toLowerCase() === "prime");
  if (alreadyHasPrime) return { changed: false, value: cleaned.join(", ") };
  return { changed: true, value: [...cleaned, "Prime"].join(", ") };
}

export async function ensurePrimeTagForCustomerOrders(conn, customerId) {
  const cid = Number(customerId);
  if (!Number.isFinite(cid) || cid <= 0) {
    return { updated: false, orderCount: 0 };
  }

  const orderCount = await getValidNewOrderCount(conn, cid);
  if (orderCount < 3) {
    return { updated: false, orderCount };
  }

  const [latestRows] = await conn.execute(
    `SELECT s_no, multi_tag
     FROM customers_followup
     WHERE customer_id = ?
     ORDER BY time_stamp DESC, s_no DESC
     LIMIT 1`,
    [cid]
  );

  if (latestRows.length > 0) {
    const { s_no, multi_tag } = latestRows[0];
    const next = appendPrimeTag(multi_tag);
    if (next.changed) {
      await conn.execute(
        `UPDATE customers_followup SET multi_tag = ? WHERE s_no = ?`,
        [next.value, s_no]
      );
      return { updated: true, orderCount, target: "customers_followup" };
    }
    return { updated: false, orderCount, reason: "already_present" };
  }

  const [custRows] = await conn.execute(
    `SELECT tags FROM customers WHERE customer_id = ? LIMIT 1`,
    [cid]
  );
  if (custRows.length > 0) {
    const next = appendPrimeTag(custRows[0].tags);
    if (next.changed) {
      await conn.execute(
        `UPDATE customers SET tags = ? WHERE customer_id = ?`,
        [next.value, cid]
      );
      return { updated: true, orderCount, target: "customers" };
    }
  }

  return { updated: false, orderCount };
}
