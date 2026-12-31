import { redirect } from "next/navigation";
import { getDbConnection } from "@/lib/db";
import DemoForm from "@/app/user-dashboard/view-customer/[customerId]/demo/DemoForm";
import ViewCustomerSubpageBack from "@/components/Customers/ViewCustomerSubpageBack";
import { getSessionPayload } from "@/lib/auth";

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

export default async function SalesDemoRegistrationPage({
  params,
  searchParams,
}) {
  const { customerId } = await params;
  const sp = await searchParams;
  const qs = buildQueryString(sp);

  const payload = await getSessionPayload();
  if (!payload) {
    return null;
  }

  const userRole = payload?.role || "";
  if (String(userRole).trim().toUpperCase() !== "SALES") {
    redirect(`/user-dashboard/view-customer/${customerId}/demo${qs}`);
  }

  const username = payload.username || "Unknown";

  const conn = await getDbConnection();
  const [rows] = await conn.execute(
    `SELECT first_name, email, phone, company FROM customers WHERE customer_id = ?`,
    [customerId]
  );

  if (!rows[0]) {
    return (
      <div className="text-red-600 text-center mt-20">Customer not found.</div>
    );
  }

  const customer = rows[0];

  return (
    <div className="sales-theme-card font-plus-jakarta max-w-6xl mx-auto mt-1 p-6 bg-white shadow-lg rounded-2xl border">
      <ViewCustomerSubpageBack
        customerId={customerId}
        dashboardBase="sales-dashboard"
      />
      <h1 className="sales-theme-accent-text text-2xl font-bold text-center mb-8">
        Demo Registration
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 mb-4 text-gray-700 text-lg">
        <p>
          <strong>Name:</strong> {customer.first_name}
        </p>
        <p>
          <strong>Email:</strong> {customer.email}
        </p>
        <p>
          <strong>Phone:</strong> {customer.phone}
        </p>
        <p>
          <strong>Company:</strong> {customer.company}
        </p>
        <p>
          <strong>Sales Person Name:</strong> {username}
        </p>
      </div>

      <DemoForm
        customerId={customerId}
        customerName={customer.first_name}
        username={username}
        dashboardBase="sales-dashboard"
      />
    </div>
  );
}
