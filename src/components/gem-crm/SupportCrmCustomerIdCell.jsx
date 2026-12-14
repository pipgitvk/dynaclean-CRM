import { formatGemCustomerCode } from "@/lib/gemCustomers";

/** CRM #id with matched GEM customer code underneath (submissions table). */
export default function SupportCrmCustomerIdCell({
  crmCustomerId,
  gemCustomerId,
  gemCustomerCode,
}) {
  const crm =
    crmCustomerId != null && String(crmCustomerId).trim() !== ""
      ? String(crmCustomerId).trim()
      : "";
  if (!crm) {
    return <span className="text-slate-400">—</span>;
  }

  const gemRaw = gemCustomerId ?? gemCustomerCode;
  let gemLabel = "";
  if (gemCustomerCode && String(gemCustomerCode).trim()) {
    gemLabel = String(gemCustomerCode).trim();
  } else if (gemRaw != null && String(gemRaw).trim() !== "") {
    gemLabel = formatGemCustomerCode(gemRaw);
  }

  return (
    <div className="flex flex-col gap-0.5 leading-tight">
      <span className="font-semibold text-violet-700">#{crm}</span>
      {gemLabel ? (
        <span className="text-[11px] font-semibold text-amber-700">{gemLabel}</span>
      ) : null}
    </div>
  );
}