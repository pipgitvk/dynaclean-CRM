/** Support list slug from query (fixes corrupted values like `submissions/support/submissions`). */
export function normalizeSupportType(raw) {
  let s = String(raw || "submissions").trim();
  if (!s) return "submissions";
  if (s.includes("/")) {
    const parts = s.split("/").filter(Boolean);
    const supportIdx = parts.indexOf("support");
    if (supportIdx >= 0 && parts[supportIdx + 1]) {
      return normalizeSupportType(parts[supportIdx + 1]);
    }
    return parts[0] || "submissions";
  }
  return s;
}

export function isFromGemSupport(searchParams) {
  const from =
    typeof searchParams?.get === "function"
      ? searchParams.get("from")
      : searchParams?.from;
  return from === "support";
}

/** Query string when opening bid new/edit from GEM Support list. */
export function supportBidQueryString(supportType) {
  const qs = new URLSearchParams({
    from: "support",
    supportType: normalizeSupportType(supportType),
  });
  return `?${qs.toString()}`;
}

export function getSupportBackHref(searchParams, gemCrmBase) {
  if (!isFromGemSupport(searchParams)) return null;
  const type =
    typeof searchParams?.get === "function"
      ? searchParams.get("supportType")
      : searchParams?.supportType;
  const base = gemCrmBase || "/admin-dashboard/gem-crm";
  return `${base}/support/${normalizeSupportType(type)}`;
}

/** Back / cancel destination: support list when `from=support`, else default. */
export function gemBidBackHref({ searchParams, defaultHref, gemCrmBase }) {
  const base =
    gemCrmBase ||
    (defaultHref ? String(defaultHref).replace(/\/bids\/?$/, "") : undefined);
  return getSupportBackHref(searchParams, base) || defaultHref;
}

/** Keep support return context on in-flow links (e.g. view → edit). */
export function withSupportReturnContext(path, searchParams) {
  const back = getSupportBackHref(searchParams);
  if (!back) return path;
  if (/[?&]from=support(?:&|$)/.test(path)) return path;
  const rawType =
    typeof searchParams?.get === "function"
      ? searchParams.get("supportType")
      : searchParams?.supportType;
  const type = normalizeSupportType(rawType);
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}from=support&supportType=${encodeURIComponent(type)}`;
}