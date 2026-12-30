import InquiryListPage from "@/components/Leads/InquiryListPage";

export const dynamic = "force-dynamic";

export default function NewAssignedInquiriesPage() {
  return (
    <InquiryListPage
      apiUrl="/api/sales-dashboard/assigned-inquiries?type=new_assigned"
      title="New Assigned Inquiries"
      subtitle="Assigned inquiries with Status: New"
      badgeClass="bg-violet-100 text-violet-700"
      backHref="/sales-dashboard"
      variant="fresh"
    />
  );
}
