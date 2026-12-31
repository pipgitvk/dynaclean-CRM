let ensuredPromise = null;

export async function ensureCustomerHideFromTlReportColumn(conn) {
  if (ensuredPromise) return ensuredPromise;
  ensuredPromise = (async () => {
    const [cols] = await conn.execute(
      `SHOW COLUMNS FROM customers LIKE 'hide_from_tl_report'`
    );
    if (!cols || cols.length === 0) {
      await conn.execute(
        `ALTER TABLE customers ADD COLUMN hide_from_tl_report TINYINT(1) NOT NULL DEFAULT 0`
      );
    }
  })().catch((err) => {
    ensuredPromise = null;
    throw err;
  });
  return ensuredPromise;
}
