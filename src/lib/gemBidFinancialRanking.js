export const FINANCIAL_OUR_POSITION_OPTIONS = Array.from({ length: 10 }, (_, i) => {
  const n = i + 1;
  return { value: `l${n}`, label: `L${n}` };
});

export const FINANCIAL_OUR_POSITION_VALUES = FINANCIAL_OUR_POSITION_OPTIONS.map(
  (o) => o.value,
);

const EMPTY_TOP = () => ({ name: "", price: "" });

export function emptyFinancialRankingForm() {
  return {
    our_position: "",
    our_price: "",
    l1: EMPTY_TOP(),
    l2: EMPTY_TOP(),
    l3: EMPTY_TOP(),
  };
}

export function normalizeOurPosition(value) {
  const s = String(value || "").trim().toLowerCase();
  return FINANCIAL_OUR_POSITION_VALUES.includes(s) ? s : null;
}

export function labelOurPosition(value) {
  const k = normalizeOurPosition(value);
  if (!k) return "—";
  return k.toUpperCase();
}

export function formatFinancialInr(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Snapshot stored on follow-up row or derived from `bids` columns. */
export function financialRankingFromStored(raw) {
  if (raw == null || raw === "") return null;
  let data = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== "object") return null;
  const our_position = normalizeOurPosition(data.our_position);
  if (!our_position) return null;
  const our_price = parsePrice(data.our_price);
  const tiers = ["l1", "l2", "l3"];
  const out = { our_position, our_price, l1: null, l2: null, l3: null };
  for (const key of tiers) {
    const name = String(data[key]?.name || "").trim();
    const price = parsePrice(data[key]?.price);
    if (!name || price == null) return null;
    out[key] = { name, price };
  }
  return out;
}

export function financialRankingFromBidColumns(bid) {
  if (!bid) return null;
  return financialRankingFromStored({
    our_position: bid.financial_our_position,
    our_price: bid.financial_our_price,
    l1: { name: bid.financial_l1_name, price: bid.financial_l1_price },
    l2: { name: bid.financial_l2_name, price: bid.financial_l2_price },
    l3: { name: bid.financial_l3_name, price: bid.financial_l3_price },
  });
}

export function financialRankingForFollowupRow(followup, bidRow = null) {
  const fromJson = financialRankingFromStored(followup?.financial_ranking_json);
  if (fromJson) return fromJson;
  if (
    String(followup?.bid_submit_status || "").toLowerCase() === "financial_completed" &&
    bidRow
  ) {
    return financialRankingFromBidColumns(bidRow);
  }
  return null;
}

export function parsePrice(value) {
  const s = String(value ?? "").trim().replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/** @param {ReturnType<typeof emptyFinancialRankingForm>} form */
export function validateFinancialRankingForm(form) {
  const our_position = normalizeOurPosition(form?.our_position);
  if (!our_position) {
    return { ok: false, error: "Select our position (L1–L10)" };
  }
  const our_price = parsePrice(form?.our_price);
  if (our_price == null) {
    return { ok: false, error: "Our price (without GST) is required" };
  }
  const tiers = ["l1", "l2", "l3"];
  for (const key of tiers) {
    const name = String(form?.[key]?.name || "").trim();
    const price = parsePrice(form?.[key]?.price);
    if (!name) {
      return { ok: false, error: `${key.toUpperCase()} company name is required` };
    }
    if (price == null) {
      return { ok: false, error: `${key.toUpperCase()} price is required` };
    }
  }
  return {
    ok: true,
    data: {
      our_position,
      our_price,
      l1: { name: String(form.l1.name).trim(), price: parsePrice(form.l1.price) },
      l2: { name: String(form.l2.name).trim(), price: parsePrice(form.l2.price) },
      l3: { name: String(form.l3.name).trim(), price: parsePrice(form.l3.price) },
    },
  };
}

export function financialRankingFromBidRow(bid) {
  if (!bid) return emptyFinancialRankingForm();
  const our = normalizeOurPosition(bid.financial_our_position) || "";
  return {
    our_position: our,
    our_price:
      bid.financial_our_price != null && bid.financial_our_price !== ""
        ? String(bid.financial_our_price)
        : "",
    l1: {
      name: String(bid.financial_l1_name || "").trim(),
      price:
        bid.financial_l1_price != null && bid.financial_l1_price !== ""
          ? String(bid.financial_l1_price)
          : "",
    },
    l2: {
      name: String(bid.financial_l2_name || "").trim(),
      price:
        bid.financial_l2_price != null && bid.financial_l2_price !== ""
          ? String(bid.financial_l2_price)
          : "",
    },
    l3: {
      name: String(bid.financial_l3_name || "").trim(),
      price:
        bid.financial_l3_price != null && bid.financial_l3_price !== ""
          ? String(bid.financial_l3_price)
          : "",
    },
  };
}

export function hasCompleteFinancialRanking(form) {
  return validateFinancialRankingForm(form).ok;
}

/** API / stored shape → form for modal inputs */
export function financialRankingToFormInput(data) {
  if (!data) return emptyFinancialRankingForm();
  return {
    our_position: data.our_position || "",
    our_price: data.our_price != null ? String(data.our_price) : "",
    l1: {
      name: data.l1?.name || "",
      price: data.l1?.price != null ? String(data.l1.price) : "",
    },
    l2: {
      name: data.l2?.name || "",
      price: data.l2?.price != null ? String(data.l2.price) : "",
    },
    l3: {
      name: data.l3?.name || "",
      price: data.l3?.price != null ? String(data.l3.price) : "",
    },
  };
}

export async function ensureBidFinancialRankingColumns(conn) {
  const addCol = async (sql) => {
    try {
      await conn.execute(sql);
    } catch {
      /* exists */
    }
  };
  const cols = [
    "financial_our_position VARCHAR(8) NULL",
    "financial_our_price DECIMAL(15, 2) NULL",
    "financial_l1_name VARCHAR(255) NULL",
    "financial_l1_price DECIMAL(15, 2) NULL",
    "financial_l2_name VARCHAR(255) NULL",
    "financial_l2_price DECIMAL(15, 2) NULL",
    "financial_l3_name VARCHAR(255) NULL",
    "financial_l3_price DECIMAL(15, 2) NULL",
  ];
  for (const def of cols) {
    await addCol(`ALTER TABLE bids ADD COLUMN IF NOT EXISTS ${def}`);
  }
  try {
    const [fuInfo] = await conn.execute("DESCRIBE gem_bid_followups");
    const fuCols = new Set(fuInfo.map((row) => row.Field));
    if (!fuCols.has("financial_ranking_json")) {
      await conn.execute(
        `ALTER TABLE gem_bid_followups ADD COLUMN financial_ranking_json JSON NULL`,
      );
    }
  } catch (e) {
    console.warn("[gemBidFinancialRanking] followups column:", e?.message);
  }
}