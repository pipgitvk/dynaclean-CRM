export const GEM_SUPPORT_GEM_CATEGORIES = [
  "Scrubber",
  "Sweeper Truck",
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

export function isSupportSubmissionsNewBid(searchParams) {
  const from =
    typeof searchParams?.get === "function"
      ? searchParams.get("from")
      : searchParams?.from;
  const type =
    typeof searchParams?.get === "function"
      ? searchParams.get("supportType")
      : searchParams?.supportType;
  return from === "support" && (type || "submissions") === "submissions";
}