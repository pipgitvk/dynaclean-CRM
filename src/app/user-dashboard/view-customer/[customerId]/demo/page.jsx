import { redirect } from "next/navigation";
import { getDbConnection } from "@/lib/db";
import DemoForm from "./DemoForm";
import ViewCustomerSubpageBack from "@/components/Customers/ViewCustomerSubpageBack";
import { cookies } from "next/headers";
import jwt from "jsonwebtoken";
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

export default async function DemoRegistrationPage({ params, searchParams }) {
  const { customerId } = await params;
  const sp = await searchParams;
  const qs = buildQueryString(sp);

  const payload = await getSessionPayload();
  if (!payload) {
    return null;
  }

  if (String(payload.role || "").trim().toUpperCase() === "SALES") {
    redirect(`/sales-dashboard/view-customer/${customerId}/demo${qs}`);
  }

  const username = payload.username || "Unknown";

  // ✅ Connect to DB
  const conn = await getDbConnection();

  // ✅ Fetch customer details
  const [rows] = await conn.execute(
    `SELECT first_name, email, phone, company FROM customers WHERE customer_id = ?`,
    [customerId],
  );

  // await conn.end();

  if (!rows[0]) {
    return (
      <div className="text-red-600 text-center mt-20">Customer not found.</div>
    );
  }

  const customer = rows[0];

  // ✅ Render
  return (
    <div className="max-w-6xl mx-auto mt-1 p-6 bg-white shadow-lg rounded-xl">
      <ViewCustomerSubpageBack
        customerId={customerId}
        dashboardBase="user-dashboard"
      />
      <h1 className="text-2xl font-bold text-center mb-8 text-gray-700">
        Demo Registration
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 mb-2 text-gray-700 text-lg">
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
      />
    </div>
  );
}
