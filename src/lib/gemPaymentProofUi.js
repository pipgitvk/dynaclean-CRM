/** Browser-safe constants/helpers for GEM payment proof UI (no Node imports). */

export const GEM_PAYMENT_PROOF_MAX_MB = 15;

export const GEM_PAYMENT_PROOF_ACCEPT =
  ".png,.pdf,.jpg,.jpeg,image/png,image/jpeg,application/pdf";

function sanitizeProxyFilename(name) {
  return String(name || "")
    .replace(/[\r\n"/\\]+/g, "")
    .trim()
    .slice(0, 180);
}

/** Ensure downloaded/opened files have a proper extension for the browser. */
export function gemPaymentProofDownloadFilename(documentName, fileUrl) {
  const url = String(fileUrl || "").toLowerCase();
  let name = sanitizeProxyFilename(documentName) || "payment-proof";
  if (/\.\w{2,8}$/i.test(name)) return name;

  if (url.includes(".pdf") || url.includes("/raw/upload/")) return `${name}.pdf`;
  if (url.includes(".png")) return `${name}.png`;
  if (url.includes(".jpg") || url.includes(".jpeg")) return `${name}.jpg`;
  return name;
}

export function gemPaymentProofOpenHref(fileUrl, documentName) {
  if (!fileUrl) return "#";
  const value = String(fileUrl);
  if (value.includes("cloudinary.com")) {
    const filename = gemPaymentProofDownloadFilename(documentName, value);
    const params = new URLSearchParams({
      url: value,
      filename,
    });
    return `/api/cloudinary-proxy?${params.toString()}`;
  }
  return value;
}