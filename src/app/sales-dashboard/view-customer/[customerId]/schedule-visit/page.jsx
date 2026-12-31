import { redirect } from "next/navigation";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import ViewCustomerSubpageBack from "@/components/Customers/ViewCustomerSubpageBack";
import ScheduleVisitForm from "@/components/scheduleVisit/ScheduleVisitForm";

export const dynamic = "force-dynamic";

export default async function SalesScheduleVisitPage({ params }) {
  const { customerId } = await params;

  const payload = await getSessionPayload();
  const userRole = payload?.role || "";

  if (String(userRole).trim().toUpperCase() !== "SALES") {
    redirect(`/user-dashboard/view-customer/${customerId}`);
  }

  const conn = await getDbConnection();
  const [rows] = await conn.execute(
    `SELECT customer_id, first_name, last_name, phone, email, address
     FROM customers
     WHERE customer_id = ?
     LIMIT 1`,
    [customerId]
  );

  if (!rows.length) {
    return (
      <div className="max-w-2xl mx-auto mt-20 text-center text-red-600 font-semibold">
        Customer data not found.
      </div>
    );
  }

  const customer = rows[0];
  const customerName =
    [customer.first_name, customer.last_name].filter(Boolean).join(" ").trim() ||
    "Unnamed";

  return (
    <div className="sales-theme-card font-plus-jakarta max-w-2xl mx-auto mt-6 bg-white shadow-lg rounded-2xl p-6 border text-gray-700">
      <ViewCustomerSubpageBack
        customerId={customerId}
        dashboardBase="sales-dashboard"
      />
      <h1 className="sales-theme-accent-text text-2xl font-bold mb-6 text-center">
        Schedule Visit
      </h1>

      <div className="mb-6 bg-gray-50 rounded-lg p-4 text-sm text-gray-700 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 border border-gray-100">
        <p>
          <strong>Customer:</strong> {customerName}
        </p>
        <p>
          <strong>Customer ID:</strong> {customer.customer_id}
        </p>
        {customer.phone && (
          <p>
            <strong>Contact:</strong> {customer.phone}
          </p>
        )}
        {customer.email && (
          <p>
            <strong>Email:</strong> {customer.email}
          </p>
        )}
      </div>

      <ScheduleVisitForm
        customerId={customer.customer_id}
        customerName={customerName}
        contact={customer.phone || ""}
        address={customer.address || ""}
        prefillVisitAddress={false}
        minimalForm
        redirectOnSuccess={`/sales-dashboard/view-customer/${customerId}`}
      />
    </div>
  );
}
