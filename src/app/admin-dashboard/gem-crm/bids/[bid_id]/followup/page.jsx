"use client";

import { useEffect } from "react";
import { useParams, useRouter, useSearchParams, usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import { Loader2 } from "lucide-react";
import { jakartaSans } from "@/lib/plusJakartaSans";
import { normalizeSupportType } from "@/lib/gemSupportBidNav";

/** Legacy URL — opens follow-up on support list via query (modal there). */
export default function GemBidFollowupRedirectPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const gemCrmBase = getGemCrmBasePath(usePathname());
  const bidId = params?.bid_id;
  const supportType = normalizeSupportType(searchParams.get("supportType"));

  useEffect(() => {
    if (!bidId) return;
    const qs = new URLSearchParams({ followupBid: String(bidId) });
    router.replace(`${gemCrmBase}/support/${supportType}?${qs.toString()}`);
  }, [bidId, router, supportType, gemCrmBase]);

  return (
    <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] flex justify-center py-20`}>
      <Loader2 className="h-8 w-8 animate-spin text-emerald-600" aria-hidden />
    </div>
  );
}