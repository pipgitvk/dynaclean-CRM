import SalesIncentiveClient from "@/components/targets/SalesIncentiveClient";

export default function SalesIncentivePage() {
  return (
    <div className="container mx-auto p-4 sm:p-8">
      <h1 className="mb-6 text-center text-3xl font-bold text-gray-800">Incentive</h1>
      <SalesIncentiveClient orderLinkPrefix="/sales-dashboard/order" />
    </div>
  );
}