import { getDbConnection } from "@/lib/db";
import { limitExpenseRowsToServiceEngineers } from "@/lib/expenseViewerScope";

export { limitExpenseRowsToServiceEngineers };

const EXPENSE_SERVICE_ENGINEER_ONLY_SQL = `
  AND EXISTS (
    SELECT 1 FROM rep_list r_eng
    WHERE TRIM(r_eng.username) = TRIM(e.username)
      AND UPPER(TRIM(COALESCE(r_eng.userRole, ''))) = 'SERVICE ENGINEER'
  )`;

const EXPENSE_LIST_SQL =
 `
  SELECT e.ID, e.TravelDate, e.timestamp, e.attachments, e.travel_mode, e.train_class, e.ConveyanceMode,
         e.expense_status,
         e.FromLocation, e.Tolocation,
         e.TicketCost, e.HotelCost, e.MealsCost, e.OtherExpenses,
         e.person_name, e.person_contact, e.designation, e.state, e.address, e.service_type, e.service_id,
         e.approved_amount, e.payment_date, e.approval_status, e.rejection_remark, e.username,
         e.linked_statement_ids, e.approved_by,
         COALESCE(r.status, 1) AS employee_status
  FROM expenses e
  LEFT JOIN rep_list r
    ON TRIM(r.username) = TRIM(e.username)
  ORDER BY e.TravelDate DESC
`;

export async function ensureExpenseLinkedStatementColumn(conn) {
  try {
    await conn.execute("SELECT linked_statement_ids FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN linked_statement_ids TEXT NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseTravelModeColumn(conn) {
  try {
    await conn.execute("SELECT travel_mode FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN travel_mode VARCHAR(128) NULL");
      await conn.execute(
        `UPDATE expenses
         SET travel_mode = ConveyanceMode
         WHERE (travel_mode IS NULL OR TRIM(travel_mode) = '')
           AND ConveyanceMode IS NOT NULL
           AND TRIM(ConveyanceMode) != ''`,
      );
    } catch (__) {}
  }
}

export async function ensureExpenseTrainClassColumn(conn) {
  try {
    await conn.execute("SELECT train_class FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN train_class VARCHAR(128) NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseServiceTypeColumn(conn) {
  try {
    await conn.execute("SELECT service_type FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN service_type VARCHAR(32) NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseServiceIdColumn(conn) {
  try {
    await conn.execute("SELECT service_id FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN service_id VARCHAR(64) NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseRejectionRemarkColumn(conn) {
  try {
    await conn.execute("SELECT rejection_remark FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN rejection_remark TEXT NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseStateColumn(conn) {
  try {
    await conn.execute("SELECT state FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN state VARCHAR(64) NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseAddressColumn(conn) {
  try {
    await conn.execute("SELECT address FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN address VARCHAR(512) NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseDesignationColumn(conn) {
  try {
    await conn.execute("SELECT designation FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN designation VARCHAR(128) NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseStatusColumn(conn) {
  try {
    await conn.execute("SELECT expense_status FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute("ALTER TABLE expenses ADD COLUMN expense_status VARCHAR(32) NULL");
    } catch (__) {}
  }
}

export async function ensureExpenseHotelBookingColumn(conn) {
  try {
    await conn.execute("SELECT hotel_booking FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute(
        "ALTER TABLE expenses ADD COLUMN hotel_booking VARCHAR(32) NULL",
      );
    } catch (__) {}
  }
}

export async function ensureExpenseHotelEmployeeColumn(conn) {
  try {
    await conn.execute("SELECT hotel_employee FROM expenses LIMIT 1");
  } catch (_) {
    try {
      await conn.execute(
        "ALTER TABLE expenses ADD COLUMN hotel_employee VARCHAR(128) NULL",
      );
    } catch (__) {}
  }
}

/** SBI / accounts — approved, no statement link, submit on or after this date */
export const SBI_PENDING_LINK_STATEMENTS_FROM_DATE = "2026-05-10";

/** Hub KPI — same rule as ExpenseTable “Pending approval” bucket. */
export async function countExpensePendingApproval(
  conn,
  { from = "", to = "", serviceEngineersOnly = false } = {},
) {
  let sql = `
    SELECT COUNT(*) AS c
    FROM expenses e
    WHERE LOWER(TRIM(COALESCE(e.approval_status, 'pending'))) IN ('pending', 'pending approval')
      AND (
        e.approved_amount IS NULL
        OR CAST(COALESCE(e.approved_amount, 0) AS DECIMAL(12, 2)) <= 0
      )`;
  const params = [];
  if (serviceEngineersOnly) {
    sql += EXPENSE_SERVICE_ENGINEER_ONLY_SQL;
  }
  if (from) {
    sql += " AND DATE(e.timestamp) >= ?";
    params.push(from);
  }
  if (to) {
    sql += " AND DATE(e.timestamp) <= ?";
    params.push(to);
  }
  const [rows] = await conn.execute(sql, params);
  return Number(rows?.[0]?.c || 0);
}

/** Accountant home KPI — matches ExpenseTable “Pending to linked statements”. */
export async function countExpensePendingLinkedStatements(
  conn,
  { serviceEngineersOnly = false } = {},
) {
  await ensureExpenseLinkedStatementColumn(conn);
  let sql = `
    SELECT COUNT(*) AS c
    FROM expenses e
    WHERE LOWER(TRIM(COALESCE(e.approval_status, ''))) = 'approved'
      AND (
        e.linked_statement_ids IS NULL
        OR TRIM(e.linked_statement_ids) = ''
        OR TRIM(e.linked_statement_ids) = '[]'
        OR TRIM(e.linked_statement_ids) = 'null'
      )
      AND e.timestamp IS NOT NULL
      AND TRIM(e.timestamp) NOT IN ('', '0000-00-00', '0000-00-00 00:00:00')
      AND DATE(e.timestamp) >= ?`;
  if (serviceEngineersOnly) {
    sql += EXPENSE_SERVICE_ENGINEER_ONLY_SQL;
  }
  const [rows] = await conn.execute(sql, [SBI_PENDING_LINK_STATEMENTS_FROM_DATE]);
  return Number(rows?.[0]?.c || 0);
}

function normalizeExpenseLinkedServiceId(raw) {
  return String(raw || "")
    .trim()
    .replace(/^#+/, "")
    .toLowerCase();
}

/** Expenses linked to INSTALLATION / COMPLAINT service IDs (serial-reports table). */
export async function fetchExpensesByServiceIds(conn, serviceIds = []) {
  const ids = [
    ...new Set(
      (serviceIds || [])
        .map((id) => String(id || "").trim().replace(/^#+/, ""))
        .filter(Boolean),
    ),
  ];
  if (!ids.length) return new Map();

  await ensureExpenseServiceIdColumn(conn);
  const placeholders = ids.map(() => "?").join(",");
  const [rows] = await conn.execute(
    `SELECT e.ID, e.service_id, e.expense_status, e.approval_status,
            e.TicketCost, e.HotelCost, e.MealsCost, e.OtherExpenses,
            e.TravelDate, e.timestamp, e.username, e.approved_amount
     FROM expenses e
     WHERE TRIM(REPLACE(COALESCE(e.service_id, ''), '#', '')) IN (${placeholders})
     ORDER BY COALESCE(e.TravelDate, e.timestamp) DESC, e.ID DESC`,
    ids,
  );

  const map = new Map();
  for (const row of rows || []) {
    const key = normalizeExpenseLinkedServiceId(row.service_id);
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

export function attachExpensesToServiceRows(rows, expenseMap) {
  const map = expenseMap instanceof Map ? expenseMap : new Map();
  for (const row of rows || []) {
    const key = normalizeExpenseLinkedServiceId(row?.service_id);
    row.expenses = key && map.has(key) ? map.get(key) : [];
  }
  return rows;
}

/** Shared expense list for all-expenses and SBI expense approval dashboard. */
export async function fetchExpenseDashboardRows({ viewerRole } = {}) {
  const conn = await getDbConnection();
  await ensureExpenseLinkedStatementColumn(conn);
  await ensureExpenseTravelModeColumn(conn);
  await ensureExpenseTrainClassColumn(conn);
  await ensureExpenseRejectionRemarkColumn(conn);
  await ensureExpenseServiceTypeColumn(conn);
  await ensureExpenseServiceIdColumn(conn);
  await ensureExpenseStatusColumn(conn);
  await ensureExpenseDesignationColumn(conn);
  await ensureExpenseStateColumn(conn);
  await ensureExpenseAddressColumn(conn);
  let sql = EXPENSE_LIST_SQL;
  if (limitExpenseRowsToServiceEngineers(viewerRole)) {
    sql = sql.replace(
      "ORDER BY e.TravelDate DESC",
      `${EXPENSE_SERVICE_ENGINEER_ONLY_SQL} ORDER BY e.TravelDate DESC`,
    );
  }
  const [results] = await conn.execute(sql);
  return results;
}

/** Active internal service engineers (rep_list) — engineer filter dropdown. */
export async function fetchServiceEngineerUsernames(conn) {
  const [rows] = await conn.execute(
    `SELECT TRIM(username) AS username
     FROM rep_list
     WHERE UPPER(TRIM(COALESCE(userRole, ''))) = 'SERVICE ENGINEER'
       AND COALESCE(status, 1) = 1
     ORDER BY username ASC`,
  );
  return (rows || [])
    .map((r) => String(r.username || "").trim())
    .filter(Boolean);
}