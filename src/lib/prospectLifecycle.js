import { getTodayYmdIST } from "@/lib/prospectCommitmentRules";
import { commitmentValueToYmd } from "@/lib/orderPaymentTarget";

export const PROSPECT_LIFECYCLE = {
  pending: "pending",
  completed: "completed",
  cancelled: "cancelled",
};

export function parseCommitmentHistory(raw) {
  if (raw == null || raw === "") return [];
  if (Array.isArray(raw)) return raw;
  try {
    const v = JSON.parse(String(raw));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function commitmentHistoryToJson(entries) {
  try {
    return JSON.stringify(entries.slice(0, 50));
  } catch {
    return "[]";
  }
}

/** Append a commitment date to history when it changes. */
export function appendCommitmentHistory(prevRaw, nextYmd, meta = {}) {
  const prevYmd = commitmentValueToYmd(meta.previousYmd);
  const newYmd = commitmentValueToYmd(nextYmd);
  const list = parseCommitmentHistory(prevRaw);
  const seen = new Set(
    list.map((e) => commitmentValueToYmd(e?.date)).filter(Boolean),
  );
  if (prevYmd && !seen.has(prevYmd)) {
    list.push({ date: prevYmd, recorded_at: meta.at || new Date().toISOString() });
    seen.add(prevYmd);
  }
  if (newYmd && !seen.has(newYmd)) {
    list.push({ date: newYmd, recorded_at: meta.at || new Date().toISOString() });
  }
  list.sort((a, b) => {
    const da = commitmentValueToYmd(a?.date) || "";
    const db = commitmentValueToYmd(b?.date) || "";
    return da.localeCompare(db);
  });
  return commitmentHistoryToJson(list);
}

export function parseFieldsHistory(raw) {
  if (raw == null || raw === "") return [];
  if (Array.isArray(raw)) return raw;
  try {
    const v = JSON.parse(String(raw));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function fieldsHistoryToJson(entries) {
  try {
    return JSON.stringify(entries.slice(-50));
  } catch {
    return "[]";
  }
}

/**
 * Records a snapshot of commitment date + notes together (fields history).
 * @param {string | null} prevRaw
 * @param {{ commitment_date: string | null, notes: string | null }} next
 * @param {{ previous_commitment?: string | null, previous_notes?: string | null, at?: string }} meta
 */
export function appendProspectFieldsHistory(prevRaw, next, meta = {}) {
  const list = parseFieldsHistory(prevRaw);
  const nextCommitment = commitmentValueToYmd(next?.commitment_date) || null;
  const nextNotesRaw = next?.notes;
  const nextNotes =
    nextNotesRaw == null || String(nextNotesRaw).trim() === ""
      ? null
      : String(nextNotesRaw).trim();

  list.push({
    recorded_at: meta.at || new Date().toISOString(),
    commitment_date: nextCommitment,
    notes: nextNotes,
    previous_commitment_date:
      commitmentValueToYmd(meta.previous_commitment) || null,
    previous_notes:
      meta.previous_notes == null || String(meta.previous_notes).trim() === ""
        ? null
        : String(meta.previous_notes).trim(),
  });

  return fieldsHistoryToJson(list);
}

/** Commitment + notes history payloads for prospect UPDATE. */
export function buildProspectCommitmentNotesHistory(
  existing,
  commitment_date,
  notes,
) {
  const prevYmd = commitmentValueToYmd(existing.commitment_date);
  const nextYmd = commitmentValueToYmd(commitment_date);
  const prevNotes = existing.notes;
  const prevNotesNorm =
    prevNotes == null ? "" : String(prevNotes).trim();
  const nextNotesNorm = notes == null ? "" : String(notes).trim();

  let commitment_history = existing.commitment_history ?? null;
  if (prevYmd !== nextYmd) {
    commitment_history = appendCommitmentHistory(
      commitment_history,
      nextYmd,
      { previousYmd: prevYmd, at: new Date().toISOString() },
    );
  }

  let fields_history = existing.fields_history ?? null;
  if (prevYmd !== nextYmd || prevNotesNorm !== nextNotesNorm) {
    fields_history = appendProspectFieldsHistory(
      fields_history,
      { commitment_date, notes },
      { previous_commitment: prevYmd, previous_notes: prevNotes },
    );
  }

  return { commitment_history, fields_history };
}

export function allCommitmentDatesForDisplay(row) {
  const hist = parseCommitmentHistory(row?.commitment_history);
  const fromHist = hist
    .map((e) => commitmentValueToYmd(e?.date))
    .filter(Boolean);
  const current = commitmentValueToYmd(row?.commitment_date);
  const merged = [...fromHist];
  if (current && !merged.includes(current)) merged.push(current);
  merged.sort();
  return merged;
}

export function commitmentDatePassed(commitmentYmd, todayYmd = getTodayYmdIST()) {
  const c = commitmentValueToYmd(commitmentYmd);
  if (!c || !todayYmd) return false;
  return c < todayYmd;
}

/**
 * @param {boolean} hasOrder - neworder exists for this prospect quote
 */
export function resolveProspectLifecycleStatus(row, hasOrder) {
  const manual = String(row?.lifecycle_status ?? "")
    .trim()
    .toLowerCase();
  if (manual === PROSPECT_LIFECYCLE.cancelled) {
    return PROSPECT_LIFECYCLE.cancelled;
  }
  if (hasOrder || String(row?.order_id ?? "").trim()) {
    return PROSPECT_LIFECYCLE.completed;
  }
  return PROSPECT_LIFECYCLE.pending;
}

export function lifecycleStatusBadge(status) {
  const s = String(status ?? "").toLowerCase();
  if (s === PROSPECT_LIFECYCLE.completed) {
    return {
      label: "Completed",
      cls: "inline-flex items-center gap-1 bg-green-100 text-green-700 text-xs font-semibold px-2 py-1 rounded-full border border-green-300",
      dotCls: "w-2 h-2 rounded-full bg-green-500 inline-block",
    };
  }
  if (s === PROSPECT_LIFECYCLE.cancelled) {
    return {
      label: "Cancelled",
      cls: "inline-flex items-center gap-1 bg-rose-100 text-rose-800 text-xs font-semibold px-2 py-1 rounded-full border border-rose-200",
      dotCls: "w-2 h-2 rounded-full bg-rose-500 inline-block",
    };
  }
  return {
    label: "Pending",
    cls: "inline-flex items-center gap-1 bg-gray-100 text-gray-600 text-xs font-medium px-2 py-1 rounded-full border border-gray-200",
    dotCls: "w-2 h-2 rounded-full bg-gray-400 inline-block",
  };
}

/**
 * @param {import("mysql2/promise").PoolConnection} conn
 * @param {string[]} quoteNumbers
 */
export async function getOrderExistsByQuoteNumbers(conn, quoteNumbers) {
  const qns = [
    ...new Set(
      (quoteNumbers || []).map((x) => String(x ?? "").trim()).filter(Boolean),
    ),
  ];
  /** @type {Set<string>} */
  const found = new Set();
  if (!qns.length) return found;

  const ph = qns.map(() => "?").join(",");
  const [rows] = await conn.execute(
    `SELECT DISTINCT TRIM(no.quote_number) AS qn
     FROM neworder no
     WHERE TRIM(no.quote_number) IN (${ph})`,
    qns,
  );
  for (const r of rows || []) {
    const q = String(r.qn ?? "").trim();
    if (q) {
      found.add(q);
      found.add(q.toUpperCase());
    }
  }
  return found;
}

/**
 * @param {import("mysql2/promise").PoolConnection} conn
 * @param {string[]} quoteNumbers
 * @returns {Promise<Record<string, number>>}
 */
export async function getQuotationSubtotalByQuoteNumbers(conn, quoteNumbers) {
  const qns = [
    ...new Set(
      (quoteNumbers || []).map((x) => String(x ?? "").trim()).filter(Boolean),
    ),
  ];
  /** @type {Record<string, number>} */
  const out = {};
  if (!qns.length) return out;

  const ph = qns.map(() => "?").join(",");
  const [rows] = await conn.execute(
    `SELECT TRIM(quote_number) AS qn, subtotal, grand_total
     FROM quotations_records
     WHERE TRIM(quote_number) IN (${ph})`,
    qns,
  );
  for (const r of rows || []) {
    const q = String(r.qn ?? "").trim();
    if (!q) continue;
    let n = r.subtotal != null ? Number(r.subtotal) : NaN;
    if (!Number.isFinite(n) && r.grand_total != null) {
      n = Number(r.grand_total);
    }
    if (Number.isFinite(n)) {
      out[q] = n;
      out[q.toUpperCase()] = n;
    }
  }
  return out;
}

function quoteHasOrder(ordersSet, quoteNumber, orderId) {
  if (String(orderId ?? "").trim()) return true;
  const qn = String(quoteNumber ?? "").trim();
  if (!qn) return false;
  return ordersSet.has(qn) || ordersSet.has(qn.toUpperCase());
}

function subtotalForQuote(subMap, quoteNumber, fallbackAmount) {
  const qn = String(quoteNumber ?? "").trim();
  if (qn) {
    const v = subMap[qn] ?? subMap[qn.toUpperCase()];
    if (Number.isFinite(v)) return v;
  }
  const n = Number(fallbackAmount);
  return Number.isFinite(n) ? n : 0;
}

/**
 * @param {import("mysql2/promise").PoolConnection} conn
 * @param {object[]} rows — after payment enrichment
 */
export async function enrichProspectRowsWithLifecycle(conn, rows) {
  const list = rows || [];
  const quoteNums = list
    .map((r) => String(r.quote_number ?? "").trim())
    .filter(Boolean);
  const [ordersSet, subMap] = await Promise.all([
    getOrderExistsByQuoteNumbers(conn, quoteNums),
    getQuotationSubtotalByQuoteNumbers(conn, quoteNums),
  ]);

  return list.map((row) => {
    const has_order = quoteHasOrder(
      ordersSet,
      row.quote_number,
      row.order_id,
    );
    const lifecycle_status = resolveProspectLifecycleStatus(row, has_order);
    const amount_ex_gst = Number.isFinite(Number(row.product_amount_ex_gst))
      ? Number(row.product_amount_ex_gst)
      : subtotalForQuote(subMap, row.quote_number, row.amount);
    const commitment_dates = allCommitmentDatesForDisplay(row);
    const commitment_passed = commitmentDatePassed(row.commitment_date);
    return {
      ...row,
      has_order,
      lifecycle_status,
      lifecycle_badge: lifecycleStatusBadge(lifecycle_status),
      amount_ex_gst,
      commitment_dates,
      commitment_passed,
    };
  });
}
