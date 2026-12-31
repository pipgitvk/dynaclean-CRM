import { redirect } from "next/navigation";
import PerformaInvoiceClient from "@/components/invoice/PerformaInvoiceClient";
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

export default async function PerformaInvoicePage({ searchParams }) {
  const sp = await searchParams;
  const session = await getSessionPayload();
  if (String(session?.role || "").trim().toUpperCase() === "SALES") {
    redirect(`/sales-dashboard/invoices/performa${buildQueryString(sp)}`);
  }

  const today = new Date().toISOString().split("T")[0];
  const invoiceNumber = "Auto-generated on submit";
  const initialQuotationNumber = String(sp?.quotation_number || "").trim();

  return (
    <div className="max-w-screen-xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-bold text-gray-800 mb-2">New Performa Invoice</h1>
      <PerformaInvoiceClient
        invoiceNumber={invoiceNumber}
        invoiceDate={today}
        onSuccessRedirect="/user-dashboard/performa-invoices"
        initialQuotationNumber={initialQuotationNumber}
      />
    </div>
  );
}
