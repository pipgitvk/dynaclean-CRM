import { redirect, notFound } from "next/navigation";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import CustomerQuotationsTable from "@/components/Quotation/CustomerQuotationsTable";
import { headers } from "next/headers";
import { isDashboardEmbedPage } from "@/lib/dashboardEmbed";

export const dynamic = "force-dynamic";

function buildQueryString(sp) {
  if (!sp || typeof sp !== "object") return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) {
      v.forEach((item) => {
        if (item !== undefined && item !== null) params.append(k, String(item));
      });
    } else if (v !== undefined && v !== null) {
      params.set(k, String(v));
    }
  }
  const str = params.toString();
  return str ? `?${str}` : "";
}

export default async function SalesCustomerQuotationsPage({
  params,
  searchParams,
}) {
  const { customerId } = await params;
  const sp = await searchParams;
  const qs = buildQueryString(sp);
  const isEmbed = isDashboardEmbedPage(sp, await headers());

  const payload = await getSessionPayload();
  const username = payload?.username || "";
  const role = payload?.role || "";

  if (String(role).trim().toUpperCase() !== "SALES") {
    redirect(`/user-dashboard/view-customer/${customerId}/quotations${qs}`);
  }

  const conn = await getDbConnection();
  const [rows] = await conn.execute(
    `SELECT customer_id, first_name, last_name, company FROM customers WHERE customer_id = ? LIMIT 1`,
    [customerId]
  );
  const customer = rows[0];
  if (!customer) notFound();

  const displayName =
    [customer.first_name, customer.last_name].filter(Boolean).join(" ").trim() ||
    customer.company ||
    `Customer #${customerId}`;

  return (
    <div
      className={
        isEmbed
          ? "font-plus-jakarta mx-auto px-0 py-2 text-gray-700"
          : "font-plus-jakarta mx-auto px-4 py-8 text-gray-700"
      }
    >
      <h1 className="sales-theme-accent-text text-2xl font-bold mb-1">
        All Quotations
      </h1>
      <p className="text-sm text-gray-500 mb-6">
        {displayName} · Customer ID: {customerId}
      </p>

      <CustomerQuotationsTable
        customerId={customerId}
        customerName={displayName}
        username={username}
        role={role}
        dashboardBase="sales-dashboard"
      />
    </div>
  );
}
