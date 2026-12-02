"use client";

import Link from "next/link";

function customerDisplayName(customer) {
  if (!customer) return "";
  const built = String(customer.customer_name || customer.customer_contact_name || "").trim();
  if (built) return built;
  return [customer.first_name, customer.last_name].filter(Boolean).join(" ").trim();
}

/**
 * Read-only buyer details for L1 link create / edit.
 */
export default function L1CustomerSummaryCard({
  customerId,
  customer,
  companyName,
  className = "",
}) {
  if (!customerId && !customer?.customer_id) {
    return (
      <div
        className={`rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 ${className}`}
      >
        Select a customer to see ID, name, phone and company.
      </div>
    );
  }

  const id = customer?.customer_id ?? customerId;
  const name = customerDisplayName(customer);
  const phone = String(customer?.phone || "").trim();
  const company =
    String(companyName || customer?.company || "").trim() || "—";

  const fields = [
    { label: "Customer ID", value: id ? `#${id}` : "—" },
    { label: "Name", value: name || "—" },
    { label: "Phone", value: phone || "—" },
    { label: "Company", value: company },
  ];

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
      {id ? (
        <Link
          href={`/admin-dashboard/view-customer/${id}`}
          className="mt-3 inline-block text-sm font-medium text-violet-700 hover:underline"
        >
          View customer profile
        </Link>
      ) : null}
    </div>
  );
}

export { customerDisplayName };
