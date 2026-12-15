export const GEM_SUPPORT_GEM_CATEGORIES = [
  "Scrubber",
  "Sweeper",
  "Jet Pressure Washer",
  "Vacuum Cleaner",
  "Escalator Cleaner",
  "Steam Cleaner",
  "Sofa & Carpet Cleaner",
  "Scooter Mop",
];

export const GEM_SUPPORT_PLATFORM_OPTIONS = [
  { value: "GEM", label: "GEM" },
  { value: "E Procurement", label: "E Procurement" },
];

export const GEM_SUPPORT_YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

import { isFromGemSupport, normalizeSupportType } from "@/lib/gemSupportBidNav";

export function isSupportSubmissionsNewBid(searchParams) {
  if (!isFromGemSupport(searchParams)) return false;
  const type =
    typeof searchParams?.get === "function"
      ? searchParams.get("supportType")
      : searchParams?.supportType;
  return normalizeSupportType(type) === "submissions";
}
