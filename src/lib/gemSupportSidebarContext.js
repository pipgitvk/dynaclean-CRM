/** Sidebar should highlight GEM Support (not GEM CRM → Bids) on these routes. */
export function isGemSupportSidebarContext(pathname, searchParams) {
  const p = String(pathname || "").replace(/\/+$/, "");
  if (!p.includes("/gem-crm/")) return false;

  if (p.includes("/gem-crm/support")) return true;
  if (p.includes("/gem-crm/l1-links")) return true;
  if (p.includes("/gem-crm/payment-followups")) return true;

  const from =
    typeof searchParams?.get === "function"
      ? searchParams.get("from")
      : searchParams?.from;

  if (from === "support" && /\/gem-crm\/bids(\/|$)/.test(p)) {
    return true;
  }

  return false;
}