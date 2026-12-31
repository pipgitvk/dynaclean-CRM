import { redirect } from "next/navigation";
import QuotationForm from "./submit-form";
import ViewCustomerSubpageBack from "@/components/Customers/ViewCustomerSubpageBack";
import { headers } from "next/headers";
import { isDashboardEmbedPage } from "@/lib/dashboardEmbed";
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

export default async function QuotationPage({ searchParams }) {
  const sp = await searchParams;
  const session = await getSessionPayload();
  if (String(session?.role || "").trim().toUpperCase() === "SALES") {
    redirect(`/sales-dashboard/quotations/new${buildQueryString(sp)}`);
  }

  const customerId =
    sp?.customerId != null ? String(sp.customerId).trim() : "";
  const isEmbed = isDashboardEmbedPage(sp, await headers());

  const today = new Date().toISOString().split("T")[0];
  const quoteNumber = "QTN" + Date.now().toString().slice(-6); // You can fetch from DB if needed

  return (
    <div
      className={
        isEmbed
          ? "max-w-screen-xl mx-auto p-3 sm:p-4 bg-white shadow-sm rounded-lg"
          : "max-w-screen-xl mx-auto p-6 bg-white shadow-md rounded-lg"
      }
    >
      {customerId ? (
        <ViewCustomerSubpageBack
          customerId={customerId}
          dashboardBase="user-dashboard"
        />
      ) : null}
      <QuotationForm quoteNumber={quoteNumber} quoteDate={today} />
    </div>
  );
}
