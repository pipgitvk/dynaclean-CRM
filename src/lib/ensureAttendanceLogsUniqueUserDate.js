import { isMeaningfulAttendancePunch } from "@/lib/attendanceMeaningfulPunch";
import { parseAttendanceDateTime } from "@/lib/istDateTime";
import { ensureAttendanceCheckoutGpsTriggersAllowAdmin } from "@/lib/ensureAttendanceCheckoutGpsTriggers";

const GLOBAL_KEY = "__attendanceLogsUniqueUsernameDate__";
const UNIQUE_INDEX = "uq_attendance_logs_username_date";

const TIME_FIELDS = [
  "checkin_time",
  "checkout_time",
  "break_morning_start",
  "break_morning_end",
  "break_lunch_start",
  "break_lunch_end",
  "break_evening_start",
  "break_evening_end",
];

function punchMs(value) {
  if (!isMeaningfulAttendancePunch(value)) return null;
  const d = parseAttendanceDateTime(value);
  return d ? d.getTime() : null;
}

function pickEarlier(a, b) {
  const am = punchMs(a);
  const bm = punchMs(b);
  if (am == null) return b;
  if (bm == null) return a;
  return am <= bm ? a : b;
}

function pickLater(a, b) {
  const am = punchMs(a);
  const bm = punchMs(b);
  if (am == null) return b;
  if (bm == null) return a;
  return am >= bm ? a : b;
}

function firstFilled(a, b) {
  if (a != null && String(a).trim() !== "") return a;
  if (b != null && String(b).trim() !== "") return b;
  return a ?? b ?? null;
}

function scoreRow(row) {
  let score = 0;
  if (isMeaningfulAttendancePunch(row.checkin_time)) score += 8;
  if (isMeaningfulAttendancePunch(row.checkout_time)) score += 4;
  for (const field of TIME_FIELDS) {
    if (field === "checkin_time" || field === "checkout_time") continue;
    if (isMeaningfulAttendancePunch(row[field])) score += 1;
  }
  return score;
}

function mergeDuplicateRows(rows) {
  const sorted = [...rows].sort((a, b) => {
    const ds = scoreRow(b) - scoreRow(a);
    if (ds !== 0) return ds;
    return Number(a.id) - Number(b.id);
  });
  const keeper = { ...sorted[0] };
  for (const other of sorted.slice(1)) {
    const nextIn = pickEarlier(keeper.checkin_time, other.checkin_time);
    if (nextIn !== keeper.checkin_time) {
      keeper.checkin_time = nextIn;
      keeper.checkin_latitude = other.checkin_latitude ?? keeper.checkin_latitude;
      keeper.checkin_longitude = other.checkin_longitude ?? keeper.checkin_longitude;
      keeper.checkin_address = firstFilled(other.checkin_address, keeper.checkin_address);
      keeper.checkin_photo = firstFilled(other.checkin_photo, keeper.checkin_photo);
    }
    const nextOut = pickLater(keeper.checkout_time, other.checkout_time);
    if (nextOut !== keeper.checkout_time) {
      keeper.checkout_time = nextOut;
      keeper.checkout_latitude = other.checkout_latitude ?? keeper.checkout_latitude;
      keeper.checkout_longitude = other.checkout_longitude ?? keeper.checkout_longitude;
      keeper.checkout_address = firstFilled(other.checkout_address, keeper.checkout_address);
    }
    keeper.employee_id = keeper.employee_id ?? other.employee_id;
    keeper.machine_code = firstFilled(keeper.machine_code, other.machine_code);
    keeper.admin_time_edit_remark = firstFilled(
      keeper.admin_time_edit_remark,
      other.admin_time_edit_remark,
    );
    for (const field of TIME_FIELDS) {
      if (field === "checkin_time" || field === "checkout_time") continue;
      keeper[field] = pickEarlier(keeper[field], other[field]);
    }
  }
  return { keeper, extraIds: sorted.slice(1).map((r) => r.id) };
}

async function uniqueIndexExists(conn) {
  const [rows] = await conn.query(
    `SELECT INDEX_NAME
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'attendance_logs'
       AND INDEX_NAME = ?
     LIMIT 1`,
    [UNIQUE_INDEX],
  );
  return Boolean(rows?.length);
}

async function collapseDuplicateAttendanceLogs(conn) {
  for (let i = 0; i < 40; i += 1) {
    const [groups] = await conn.query(
      `SELECT username, \`date\` AS log_date, COUNT(*) AS c
       FROM attendance_logs
       GROUP BY username, \`date\`
       HAVING c > 1
       LIMIT 100`,
    );
    if (!groups?.length) return;

    for (const group of groups) {
      const [rows] = await conn.execute(
        `SELECT * FROM attendance_logs WHERE username = ? AND date = ? ORDER BY id ASC`,
        [group.username, group.log_date],
      );
      if (!rows || rows.length < 2) continue;
      const { keeper, extraIds } = mergeDuplicateRows(rows);
      if (!extraIds.length) continue;

      try {
      await conn.execute(
        `UPDATE attendance_logs
         SET employee_id = ?,
             machine_code = ?,
             checkin_time = ?,
             checkout_time = ?,
             break_morning_start = ?,
             break_morning_end = ?,
             break_lunch_start = ?,
             break_lunch_end = ?,
             break_evening_start = ?,
             break_evening_end = ?,
             checkin_latitude = ?,
             checkin_longitude = ?,
             checkin_address = ?,
             checkout_latitude = ?,
             checkout_longitude = ?,
             checkout_address = ?
         WHERE id = ?`,
        [
          keeper.employee_id ?? null,
          keeper.machine_code ?? null,
          keeper.checkin_time ?? null,
          keeper.checkout_time ?? null,
          keeper.break_morning_start ?? null,
          keeper.break_morning_end ?? null,
          keeper.break_lunch_start ?? null,
          keeper.break_lunch_end ?? null,
          keeper.break_evening_start ?? null,
          keeper.break_evening_end ?? null,
          keeper.checkin_latitude ?? null,
          keeper.checkin_longitude ?? null,
          keeper.checkin_address ?? null,
          keeper.checkout_latitude ?? null,
          keeper.checkout_longitude ?? null,
          keeper.checkout_address ?? null,
          keeper.id,
        ],
      );

      const placeholders = extraIds.map(() => "?").join(", ");
      await conn.execute(
        `DELETE FROM attendance_logs WHERE id IN (${placeholders})`,
        extraIds,
      );
      } catch (err) {
        console.warn(
          "attendance_logs duplicate collapse skipped:",
          group.username,
          group.log_date,
          err.message,
        );
      }
    }
  }
}

export async function ensureAttendanceLogsUniqueUserDate(conn) {
  if (global[GLOBAL_KEY]) return;
  if (await uniqueIndexExists(conn)) {
    global[GLOBAL_KEY] = true;
    return;
  }

  await ensureAttendanceCheckoutGpsTriggersAllowAdmin(conn);
  await collapseDuplicateAttendanceLogs(conn);

  try {
    await conn.execute(
      `ALTER TABLE attendance_logs
       ADD UNIQUE KEY ${UNIQUE_INDEX} (username, date)`,
    );
    global[GLOBAL_KEY] = true;
  } catch (err) {
    if (err?.code === "ER_DUP_KEYNAME" || err?.code === "ER_MULTIPLE_PRI_KEY") {
      global[GLOBAL_KEY] = true;
      return;
    }
    if (err?.code === "ER_DUP_ENTRY") {
      await collapseDuplicateAttendanceLogs(conn);
      try {
        await conn.execute(
          `ALTER TABLE attendance_logs
           ADD UNIQUE KEY ${UNIQUE_INDEX} (username, date)`,
        );
        global[GLOBAL_KEY] = true;
      } catch (retryErr) {
        console.warn(
          "attendance_logs unique (username, date) not applied:",
          retryErr.message,
        );
      }
      return;
    }
    console.warn("attendance_logs unique (username, date) not applied:", err.message);
  }
}

export async function upsertAttendanceCheckin(
  conn,
  {
    username,
    dateYmd,
    checkinTime,
    latitude = null,
    longitude = null,
    address = null,
    employeeId = null,
    machineCode = null,
  },
) {
  await ensureAttendanceLogsUniqueUserDate(conn);

  const [existingRows] = await conn.execute(
    `SELECT id, checkin_time
     FROM attendance_logs
     WHERE username = ? AND date = ?
     ORDER BY (checkin_time IS NULL), id ASC
     LIMIT 1`,
    [username, dateYmd],
  );
  const existing = existingRows[0];
  if (existing && isMeaningfulAttendancePunch(existing.checkin_time)) {
    return { alreadyCheckedIn: true, id: existing.id };
  }

  if (existing) {
    await conn.execute(
      `UPDATE attendance_logs
       SET checkin_time = ?,
           checkin_latitude = COALESCE(checkin_latitude, ?),
           checkin_longitude = COALESCE(checkin_longitude, ?),
           checkin_address = COALESCE(checkin_address, ?),
           employee_id = COALESCE(employee_id, ?),
           machine_code = COALESCE(machine_code, ?)
       WHERE id = ?
         AND (checkin_time IS NULL OR TRIM(checkin_time) = '')`,
      [
        checkinTime,
        latitude,
        longitude,
        address,
        employeeId,
        machineCode,
        existing.id,
      ],
    );
    return { alreadyCheckedIn: false, id: existing.id, updated: true };
  }

  await conn.execute(
    `INSERT INTO attendance_logs
      (username, employee_id, machine_code, date, checkin_time, checkin_latitude, checkin_longitude, checkin_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      checkin_time = IF(checkin_time IS NULL OR TRIM(checkin_time) = '', VALUES(checkin_time), checkin_time),
      checkin_latitude = COALESCE(checkin_latitude, VALUES(checkin_latitude)),
      checkin_longitude = COALESCE(checkin_longitude, VALUES(checkin_longitude)),
      checkin_address = COALESCE(checkin_address, VALUES(checkin_address)),
      employee_id = COALESCE(employee_id, VALUES(employee_id)),
      machine_code = COALESCE(machine_code, VALUES(machine_code))`,
    [
      username,
      employeeId,
      machineCode,
      dateYmd,
      checkinTime,
      latitude,
      longitude,
      address,
    ],
  );
  return { alreadyCheckedIn: false, inserted: true };
}
