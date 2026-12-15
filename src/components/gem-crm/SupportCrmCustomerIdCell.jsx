import Link from "next/link";
import { formatGemCustomerCode } from "@/lib/gemCustomers";

function isPlaceholderText(value) {
  const t = String(value ?? "").trim();
  if (!t) return true;
  return /^(n\/?a|none|null|-|—)$/i.test(t);
}

function normalizedCrmId(crmCustomerId) {
  if (crmCustomerId == null) return "";
  const t = String(crmCustomerId).trim();
  if (isPlaceholderText(t)) return "";
  return t;
}

function resolveGemCustomerId(
  gemCustomerId,
  supportCrmGemCustomerId,
  deptGemCustomerId,
) {
  for (const raw of [gemCustomerId, supportCrmGemCustomerId, deptGemCustomerId]) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function gemLabelFromId(gemCustomerId, gemCustomerCode) {
  const codeRaw = gemCustomerCode != null ? String(gemCustomerCode).trim() : "";
  if (codeRaw && !isPlaceholderText(codeRaw)) return codeRaw;
  if (gemCustomerId != null && Number(gemCustomerId) > 0) {
    return formatGemCustomerCode(gemCustomerId);
  }
  return "";
}

/**
 * Customer ID column: GEM code on top, CRM # below (only when each is linked).
 */
const idLinkFocus =
  "rounded-sm hover:underline focus:outline-none focus:ring-2 focus:ring-amber-300 focus:ring-offset-1";

export default function SupportCrmCustomerIdCell({
  crmCustomerId,
  gemCustomerId,
  gemCustomerCode,
  gemCrmBase = "/admin-dashboard/gem-crm",
}) {
  const crm = normalizedCrmId(crmCustomerId);
  const gem = gemLabelFromId(gemCustomerId, gemCustomerCode);

  if (!crm && !gem) {
    return null;
  }

  const gemHref = `${gemCrmBase.replace(/\/$/, "")}/support/customers?search=${encodeURIComponent(gem)}`;
  const crmHref = `/admin-dashboard/view-customer/${encodeURIComponent(crm)}`;

  return (
    <div className="min-w-[5.5rem] max-w-[10rem] space-y-1 leading-tight">
      {gem ? (
        <Link
          href={gemHref}
          className={`block text-sm font-bold text-amber-700 ${idLinkFocus}`}
          title={`GEM customer ${gem}`}
        >
          {gem}
        </Link>
      ) : null}
      {crm ? (
        <Link
          href={crmHref}
          className={`block text-sm font-semibold text-violet-700 ${idLinkFocus}`}
          title={`CRM customer ${crm}`}
        >
          #{crm}
        </Link>
      ) : null}
    </div>
  );
}

/** Resolve display fields from a support bids list row. */
export function supportCrmCustomerIdCellPropsFromBidRow(row) {
  if (!row) return {};
  const crm =
    normalizedCrmId(row.support_crm_customer_id) ||
    normalizedCrmId(row.customer_id);
  const gemId = resolveGemCustomerId(
    row.gem_customer_id,
    row.support_crm_gem_customer_id,
    row.dept_gem_customer_id,
  );
  return {
    crmCustomerId: crm || null,
    gemCustomerId: gemId,
    gemCustomerCode: null,
  };
}