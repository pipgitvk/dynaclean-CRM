import Link from "next/link";
import { Truck } from "lucide-react";

/** Accounts order menu → create delivery challan (optional order_id for context). */
export default function OrderDeliveryChallanMenuLink({
  order,
  basePath = "/accounts-dashboard",
  onClick,
}) {
  const orderId = String(order?.order_id || "").trim();
  const params = new URLSearchParams();
  if (orderId) params.set("order_id", orderId);
  params.set("return_to", `${basePath}/order`);
  const query = params.toString();

  return (
    <Link
      href={`${basePath}/delivery-challan/add${query ? `?${query}` : ""}`}
      className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-gray-700"
      title="Add Delivery Challan"
      onClick={onClick}
    >
      <Truck size={16} />
      <span>Add Delivery Challan</span>
    </Link>
  );
}