import SalesIncentiveClient from "@/components/targets/SalesIncentiveClient";

export default function SalesIncentivePage() {
  return (
    <div className="container mx-auto p-4 sm:p-8">
      <SalesIncentiveClient orderLinkPrefix="/sales-dashboard/order" />
    </div>
  );
}