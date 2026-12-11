import logo1 from "@/components/logo1.jpg";

function getImportedImageSrc(mod) {
  if (!mod) return "";
  if (typeof mod === "string") return mod;
  if (typeof mod === "object" && mod !== null && "src" in mod) return mod.src;
  return "";
}

/** Bundled logo — works on localhost without /public/logo1.jpg */
export const CREDIT_NOTE_LOGO_BUNDLED_SRC = getImportedImageSrc(logo1);

export const CREDIT_NOTE_LOGO_FALLBACKS = [
  CREDIT_NOTE_LOGO_BUNDLED_SRC,
  "/images/logo.png",
  "https://dynacleanindustries.com/logo1.jpg",
  "https://app.dynacleanindustries.com/logo1.jpg",
].filter(Boolean);

export const CREDIT_NOTE_SIGNATURE_FALLBACKS = [
  "https://app.dynacleanindustries.com/s.png",
  "https://dynacleanindustries.com/s.png",
  "/s.png",
];