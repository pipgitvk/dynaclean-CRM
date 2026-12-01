"use client";

import { useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

/** Legacy URL — opens follow-up on support list via query (modal there). */
export default function GemBidFollowupRedirectPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const bidId = params?.bid_id;
  const supportType = searchParams.get("supportType") || "submissions";

  useEffect(() => {
    if (!bidId) return;
    const qs = new URLSearchParams({ followupBid: String(bidId) });
    router.replace(`/admin-dashboard/gem-crm/support/${supportType}?${qs.toString()}`);
  }, [bidId, router, supportType]);

  return (
    <div className="flex justify-center py-20">
      <Loader2 className="h-8 w-8 animate-spin text-emerald-600" aria-hidden />
    </div>
  );
}