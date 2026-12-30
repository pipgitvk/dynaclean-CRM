import InquiryListPage from "@/components/Leads/InquiryListPage";

export const dynamic = "force-dynamic";

export default function AssignedReassignedPage() {
  return (
    <InquiryListPage
      apiUrl="/api/sales-dashboard/assigned-inquiries?type=reassigned"
      title="Total Re-assigned Inquiries"
      subtitle="Sales leads re-assigned to you"
      badgeClass="bg-teal-100 text-teal-800"
      backHref="/sales-dashboard"
      variant="fresh"
    />
  );
}
