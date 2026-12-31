import { redirect } from "next/navigation";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { ensureCustomersFollowupNotesText } from "@/lib/ensureCustomersFollowupNotesText";
import { getValidNewOrderCount } from "@/lib/autoPrimeTag";
import FollowupForm from "@/app/user-dashboard/view-customer/[customerId]/follow-up/FollowupForm";
import CustomerClientTypeEditor from "@/components/Customers/CustomerClientTypeEditor";
import ViewCustomerSubpageBack from "@/components/Customers/ViewCustomerSubpageBack";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";
import dayjs from "dayjs";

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

export default async function SalesFollowUpPage({ params, searchParams }) {
  const { customerId } = await params;
  const sp = await searchParams;
  const qs = buildQueryString(sp);

  const payload = await getSessionPayload();
  const userRole = payload?.role || "";

  if (String(userRole).trim().toUpperCase() !== "SALES") {
    redirect(`/user-dashboard/view-customer/${customerId}/follow-up${qs}`);
  }

  const conn = await getDbConnection();
  await ensureCustomersFollowupNotesText(conn);

  let [rows] = await conn.execute(
    `SELECT 
     cf.name AS followup_name, 
     cf.contact AS followup_contact, 
     cf.email AS followup_email, 
     cf.followed_date, 
     cf.notes,
     cf.multi_tag,
     c.tags,
     c.status
   FROM customers_followup cf
   JOIN customers c ON c.customer_id = cf.customer_id
   WHERE cf.customer_id = ?
   ORDER BY cf.followed_date DESC 
   LIMIT 1`,
    [customerId]
  );

  // Fallback: if no followup yet (e.g. Add Contact), get from customers table
  if (!rows.length) {
    const [custRows] = await conn.execute(
      `SELECT CONCAT(first_name, ' ', COALESCE(last_name, '')) as name, phone as contact, email, status, tags
       FROM customers WHERE customer_id = ?`,
      [customerId]
    );
    if (custRows.length) {
      rows = [
        {
          followup_name: custRows[0].name?.trim() || "—",
          followup_contact: custRows[0].contact || "—",
          followup_email: custRows[0].email || "—",
          followed_date: null,
          notes: "No previous follow-up.",
          multi_tag: "",
          tags: custRows[0].tags || "",
          status: custRows[0].status || "N/A",
        },
      ];
    }
  }

  if (!rows.length) {
    return (
      <div className="max-w-2xl mx-auto mt-20 text-center text-red-600 font-semibold">
        Customer data not found.
      </div>
    );
  }

  const customer = rows[0];
  const hasClientType = Boolean(String(customer.tags || "").trim());
  const validOrderCount = await getValidNewOrderCount(conn, customerId);
  const isPrimeCustomer =
    validOrderCount >= 3 ||
    /\bprime\b/i.test(`${customer.multi_tag || ""},${customer.tags || ""}`);
  const currentFollowedDateIST =
    formatCrmDatetimeForISTDisplay(new Date().toISOString(), "DD-MM-YYYY hh:mm A") ||
    dayjs().format("DD-MM-YYYY hh:mm A");

  return (
    <div className="sales-theme-card max-w-3xl mx-auto mt-6 bg-white shadow-lg rounded-2xl p-6 border">
      <ViewCustomerSubpageBack
        customerId={customerId}
        dashboardBase="sales-dashboard"
      />
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="sales-theme-accent-text text-2xl font-bold">
            Follow-up Entry
          </h1>
          {isPrimeCustomer && (
            <span className="inline-flex items-center rounded-full bg-yellow-400 px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-yellow-950 border border-yellow-500/40 shadow-sm">
              Prime
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:ml-auto">
          <span className="text-sm font-semibold text-gray-700 whitespace-nowrap">
            Client Type
            {!hasClientType ? <span className="text-red-500"> *</span> : ":"}
          </span>
          <CustomerClientTypeEditor
            customerId={customerId}
            initialClientType={customer.tags || ""}
          />
        </div>
      </div>

      <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-gray-700">
        <p>
          <strong>Name:</strong> {customer.followup_name}
        </p>
        <div>
          <p>
            <strong>Contact:</strong> {customer.followup_contact}
          </p>
          {customer.followup_email &&
          String(customer.followup_email).trim() &&
          String(customer.followup_email).trim() !== "—" &&
          String(customer.followup_email).trim() !== "-" ? (
            <p className="text-sm text-gray-600 mt-0.5 break-words">
              {String(customer.followup_email).trim()}
            </p>
          ) : null}
        </div>
        <p>
          <strong>Status:</strong> {customer.status || "N/A"}
        </p>
        <div className="space-y-2">
          <p>
            <strong>Last Called:</strong>{" "}
            {customer.followed_date
              ? dayjs(customer.followed_date).format("DD-MM-YYYY hh:mm A")
              : "—"}
          </p>
          <p>
            <strong>Followed Date:</strong> {currentFollowedDateIST}
          </p>
        </div>
        <p>
          <strong>Last Notes:</strong> {customer.notes}
        </p>
      </div>

      {!hasClientType ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          Please select and save <strong>Client Type *</strong> on the top right before filling out a follow-up.
        </div>
      ) : (
        <FollowupForm customerId={customerId} userRole={userRole} />
      )}
    </div>
  );
}
