import InquiryListPage from "@/components/Leads/InquiryListPage";

export const dynamic = "force-dynamic";

export default function OverdueFollowupsPage() {
  return (
    <InquiryListPage
      apiUrl="/api/leads/upcoming-summary?type=overdue"
      title="Overdue Follow-ups"
      subtitle="Due before today"
      badgeClass="bg-red-100 text-red-700"
      backHref="/sales-dashboard"
      variant="fresh"
    />
  );
}
