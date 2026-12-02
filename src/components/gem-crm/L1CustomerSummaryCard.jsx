"use client";

import Link from "next/link";

function customerDisplayName(customer) {
  if (!customer) return "";
  const built = String(customer.customer_name || customer.customer_contact_name || "").trim();
  if (built) return built;
  return [customer.first_name, customer.last_name].filter(Boolean).join(" ").trim();
}

function gemCustomerCode(customer, gemCustomerId) {
  const code = String(customer?.customer_code || "").trim();
  if (code) return code;
  const id = customer?.gem_customer_id ?? gemCustomerId;
  return id != null && String(id).trim() !== ""
    ? `GEM-${String(id).padStart(3, "0")}`
    : "";
}

/**
 * Read-only buyer details for L1 link create / edit.
 * Supports GEM customers (`gem_customers`) and legacy `customers`.
 */
export default function L1CustomerSummaryCard({
  customerId,
  gemCustomerId,
  customer,
  companyName,
  className = "",
}) {
  const isGem = Boolean(
    gemCustomerId || customer?.gem_customer_id != null || customer?.customer_code,
  );

  if (!customerId && !gemCustomerId && !customer) {
    return (
      <div
        className={`rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 ${className}`}
      >
        Select a customer to see ID, name, phone and company.
      </div>
    );
  }

  const id = isGem ? gemCustomerCode(customer, gemCustomerId) : customer?.customer_id ?? customerId;
  const name = isGem ? String(customer?.person_name || "").trim() : customerDisplayName(customer);
  const phone = String((isGem ? customer?.contact : customer?.phone) || "").trim();
  const company =
    String(companyName || (isGem ? customer?.company_name : customer?.company) || "").trim() || "—";

  const fields = [
    { label: isGem ? "GEM Customer ID" : "Customer ID", value: id || "—" },
    { label: "Name", value: name || "—" },
    { label: "Phone", value: phone || "—" },
    { label: "Company", value: company },
  ];

  const profileId = !isGem ? customer?.customer_id ?? customerId : null;

  return (
    <div
      className={`rounded-lg border border-sky-100 bg-sky-50/80 px-4 py-3 ${className}`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-sky-800">Customer</p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.label}>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              {f.label}
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900 break-words">{f.value}</dd>
          </div>
        ))}
      </dl>
      {profileId ? (
        <Link
          href={`/admin-dashboard/view-customer/${profileId}`}
          className="mt-3 inline-block text-sm font-medium text-violet-700 hover:underline"
        >
          View customer profile
        </Link>
      ) : null}
    </div>
  );
}
