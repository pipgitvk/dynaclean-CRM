/** Query string when opening bid new/edit/view from GEM Support list. */
export function supportBidQueryString(supportType) {
  const qs = new URLSearchParams({
    from: "support",
    supportType: supportType || "submissions",
  });
  return `?${qs.toString()}`;
}

export function getSupportBackHref(searchParams, gemCrmBase) {
  const params = searchParams;
  const from =
    typeof params?.get === "function"
      ? params.get("from")
      : params?.from;
  if (from !== "support") return null;
  const type =
    (typeof params?.get === "function"
      ? params.get("supportType")
      : params?.supportType) || "submissions";
  const base = gemCrmBase || "/admin-dashboard/gem-crm";
  return `${base}/support/${type}`;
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
  const type =
    (typeof searchParams?.get === "function"
      ? searchParams.get("supportType")
      : searchParams?.supportType) || "submissions";
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}from=support&supportType=${encodeURIComponent(type)}`;
}