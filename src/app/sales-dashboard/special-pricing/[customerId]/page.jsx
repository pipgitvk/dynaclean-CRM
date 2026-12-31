import { redirect } from "next/navigation";
import { getSessionPayload } from "@/lib/auth";
import CustomerSpecialPriceContent from "@/components/specialPrice/CustomerSpecialPriceContent";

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

export default async function SalesCustomerSpecialPricePage({
  params,
  searchParams,
}) {
  const { customerId } = await params;
  const sp = await searchParams;
  const qs = buildQueryString(sp);

  const payload = await getSessionPayload();
  if (!payload) return null;

  if (String(payload.role || "").trim().toUpperCase() !== "SALES") {
    redirect(`/user-dashboard/special-pricing/${customerId}${qs}`);
  }

  return (
    <CustomerSpecialPriceContent
      customerId={customerId}
      dashboardBase="sales-dashboard"
    />
  );
}
