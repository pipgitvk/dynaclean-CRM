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
    l1: EMPTY_TOP(),
    l2: EMPTY_TOP(),
    l3: EMPTY_TOP(),
  };
}

export function normalizeOurPosition(value) {
  const s = String(value || "").trim().toLowerCase();
  return FINANCIAL_OUR_POSITION_VALUES.includes(s) ? s : null;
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