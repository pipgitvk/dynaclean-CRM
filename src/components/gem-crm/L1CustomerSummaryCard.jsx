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
  variant = "sky",
}) {
  const isGem = Boolean(
    gemCustomerId || customer?.gem_customer_id != null || customer?.customer_code,
  );

  if (!customerId && !gemCustomerId && !customer) {
    return (
      <div
        className={`rounded-xl border border-dashed px-4 py-3 text-sm ${
          variant === "violet"
            ? "border-violet-200 bg-violet-50/70 text-violet-700"
            : variant === "amber"
              ? "border-amber-200 bg-amber-50/70 text-amber-800"
              : "border-slate-200 bg-slate-50 text-slate-500"
        } ${className}`}
      >
        {variant === "violet"
          ? "Select a GEM customer to see the ID, name, phone and company."
          : variant === "amber"
            ? "Select a CRM customer to display their details."
          : "Select a customer to see ID, name, phone and company."}
      </div>
    );
  }

  const id = isGem ? gemCustomerCode(customer, gemCustomerId) : customer?.customer_id ?? customerId;
  const name = isGem ? String(customer?.person_name || "").trim() : customerDisplayName(customer);
  const phone = String((isGem ? customer?.contact : customer?.phone) || "").trim();
  const email = String(customer?.email || "").trim();
  const company =
    String(companyName || (isGem ? customer?.company_name : customer?.company) || "").trim() || "—";

  const fields = [
    { label: isGem ? "GEM Customer ID" : "Customer ID", value: id || "—" },
    { label: "Name", value: name || "—" },
    { label: "Phone", value: phone || "—" },
    { label: "Email", value: email || "—" },
    { label: "Company", value: company },
  ];
  if (!isGem) {
    fields.push(
      { label: "Address", value: String(customer?.address || "").trim() || "—" },
      { label: "State", value: String(customer?.state || "").trim() || "—" },
      { label: "Lead Source", value: String(customer?.lead_source || "").trim() || "—" },
    );
  }

  const profileId = !isGem ? customer?.customer_id ?? customerId : null;
  const cardTheme =
    variant === "violet"
      ? "border-violet-100 bg-gradient-to-r from-violet-50 via-white to-indigo-50"
      : variant === "amber"
        ? "border-amber-100 bg-amber-50/60"
        : "border-sky-100 bg-sky-50/80";
  const headingTheme =
    variant === "violet"
      ? "text-violet-800"
      : variant === "amber"
        ? "text-amber-800"
        : "text-sky-800";

  return (
    <div
      className={`rounded-xl border px-4 py-3 ${cardTheme} ${className}`}
    >
      <p className={`text-sm font-bold ${headingTheme}`}>Customer Details</p>
      <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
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
          className={`mt-3 inline-block text-sm font-medium hover:underline ${
            variant === "amber" ? "text-amber-700" : "text-violet-700"
          }`}
        >
          View customer profile
        </Link>
      ) : null}
    </div>
  );
}
