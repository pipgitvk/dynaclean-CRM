import QuotationForm from "./submit-form";
import ViewCustomerSubpageBack from "@/components/Customers/ViewCustomerSubpageBack";
import { getSessionPayload } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function QuotationPage({ searchParams }) {
  const sp = await searchParams;
  const customerId =
    sp?.customerId != null ? String(sp.customerId).trim() : "";
  const session = await getSessionPayload();
  const isExactSales =
    String(session?.role || "").trim().toUpperCase() === "SALES";

  const today = new Date().toISOString().split("T")[0];
  const quoteNumber = "QTN" + Date.now().toString().slice(-6); // You can fetch from DB if needed

  return (
    <div
      className={
        isExactSales
          ? "sales-theme-card font-plus-jakarta max-w-screen-xl mx-auto p-6 bg-white shadow-md rounded-2xl border"
          : "max-w-screen-xl mx-auto p-6 bg-white shadow-md rounded-lg"
      }
    >
      {customerId ? (
        <ViewCustomerSubpageBack
          customerId={customerId}
          dashboardBase={isExactSales ? "sales-dashboard" : "user-dashboard"}
        />
      ) : null}
      <QuotationForm quoteNumber={quoteNumber} quoteDate={today} />
    </div>
  );
}
