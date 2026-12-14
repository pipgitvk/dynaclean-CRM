import { formatGemCustomerCode } from "@/lib/gemCustomers";

function gemLabelFromProps(gemCustomerId, gemCustomerCode) {
  const gemRaw = gemCustomerId ?? gemCustomerCode;
  if (gemCustomerCode && String(gemCustomerCode).trim()) {
    return String(gemCustomerCode).trim();
  }
  if (gemRaw != null && String(gemRaw).trim() !== "") {
    return formatGemCustomerCode(gemRaw);
  }
  return "";
}

/**
 * Submissions table — stacked customer snapshot:
 * contact name, phone, client (dept), GEM code.
 */
export default function SupportCrmCustomerIdCell({
  crmCustomerId,
  gemCustomerId,
  gemCustomerCode,
  contactName,
  phone,
  clientName,
}) {
  const crm =
    crmCustomerId != null && String(crmCustomerId).trim() !== ""
      ? String(crmCustomerId).trim()
      : "";

  const name = String(contactName || "").trim();
  const ph = String(phone || "").trim();
  let client = String(clientName || "").trim();
  if (client && name && client.toLowerCase() === name.toLowerCase()) {
    client = "";
  }
  const gem = gemLabelFromProps(gemCustomerId, gemCustomerCode);

  const lines = [];
  if (name) lines.push({ text: name, className: "font-semibold text-slate-900" });
  if (ph) lines.push({ text: ph, className: "font-medium tabular-nums text-slate-700" });
  if (client) lines.push({ text: client, className: "font-medium text-slate-600" });
  if (gem) lines.push({ text: gem, className: "text-[11px] font-bold text-amber-700" });

  if (lines.length === 0) {
    if (!crm) {
      return <span className="text-slate-400">—</span>;
    }
    return (
      <div className="flex flex-col gap-0.5 leading-tight">
        <span className="font-semibold text-violet-700">#{crm}</span>
        {gem ? <span className="text-[11px] font-semibold text-amber-700">{gem}</span> : null}
      </div>
    );
  }

  return (
    <div className="min-w-[6.5rem] max-w-[10rem] space-y-0.5 text-sm leading-snug">
      {lines.map((line) => (
        <div key={line.text} className={line.className} title={line.text}>
          {line.text}
        </div>
      ))}
    </div>
  );
}

/** Resolve display fields from a support bids list row. */
export function supportCrmCustomerIdCellPropsFromBidRow(row) {
  if (!row) return {};
  const contactName =
    row.support_crm_contact_name?.trim() ||
    row.customer_contact_name?.trim() ||
    row.support_crm_gem_person_name?.trim() ||
    "";
  const phone =
    row.support_crm_phone?.trim() ||
    row.dept_contact?.trim() ||
    row.customer_phone?.trim() ||
    row.support_crm_gem_contact?.trim() ||
    "";
  const clientName = row.dept_client_name?.trim() || "";
  return {
    crmCustomerId: row.support_crm_customer_id,
    gemCustomerId: row.support_crm_gem_customer_id,
    contactName,
    phone,
    clientName,
  };
}