"use client";

import InquiryListPage from "./InquiryListPage";

export default function FreshInquiriesView() {
  return (
    <InquiryListPage
      apiUrl="/api/leads/upcoming-summary?type=fresh"
      title="Fresh Inquiries"
      subtitle="Status: New"
      badgeClass="bg-violet-100 text-violet-700"
      backHref="/sales-dashboard"
      showCallStatus={false}
      variant="fresh"
    />
  );
}
