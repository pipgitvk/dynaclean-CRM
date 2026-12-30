import InquiryListPage from "@/components/Leads/InquiryListPage";

export const dynamic = "force-dynamic";

export default function TodayFollowupsPage() {
  return (
    <InquiryListPage
      apiUrl="/api/leads/upcoming-summary?type=today"
      title="Today Required Follow-up"
      subtitle="Follow-up due today"
      badgeClass="bg-amber-100 text-amber-800"
      backHref="/sales-dashboard"
      variant="fresh"
    />
  );
}
