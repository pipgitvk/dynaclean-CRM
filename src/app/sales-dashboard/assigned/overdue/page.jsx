import InquiryListPage from "@/components/Leads/InquiryListPage";

export const dynamic = "force-dynamic";

export default function AssignedOverduePage() {
  return (
    <InquiryListPage
      apiUrl="/api/sales-dashboard/assigned-inquiries?type=overdue"
      title="Overdue Assigned Follow-ups"
      subtitle="Assigned follow-ups due before today"
      badgeClass="bg-red-100 text-red-700"
      backHref="/sales-dashboard"
      variant="fresh"
    />
  );
}
