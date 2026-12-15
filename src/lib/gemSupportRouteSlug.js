/** Support list slug from dynamic param or pathname (director static segments). */
export function gemSupportSlugFromRoute(pathname, params) {
  const fromParam = String(params?.type ?? "").trim();
  if (fromParam) return fromParam;
  const match = String(pathname || "").match(/\/gem-crm\/support\/([^/?#]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}