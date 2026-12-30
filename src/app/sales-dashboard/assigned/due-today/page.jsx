import InquiryListPage from "@/components/Leads/InquiryListPage";

export const dynamic = "force-dynamic";

export default function AssignedDueTodayPage() {
  return (
    <InquiryListPage
      apiUrl="/api/sales-dashboard/assigned-inquiries?type=due_today"
      title="Follow-up Due Today"
      subtitle="Assigned follow-ups due today"
      badgeClass="bg-amber-100 text-amber-800"
      backHref="/sales-dashboard"
      variant="fresh"
    />
  );
}
