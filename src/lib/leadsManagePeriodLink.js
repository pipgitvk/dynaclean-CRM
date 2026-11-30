/** Append ?from=&to= for quick-bulk period → detail page handoff. */
export function withLeadsManagePeriodHref(path, from, to) {
  const base = String(path || "").trim();
  if (!base) return base;
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const q = params.toString();
  return q ? `${base}?${q}` : base;
}

export function readLeadsManagePeriodFromUrl() {
  if (typeof window === "undefined") return { from: "", to: "" };
  const params = new URLSearchParams(window.location.search);
  return {
    from: String(params.get("from") || "").trim(),
    to: String(params.get("to") || "").trim(),
  };
}