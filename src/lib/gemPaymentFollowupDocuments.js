import path from "path";
import { GEM_PAYMENT_PROOF_MAX_MB } from "@/lib/gemPaymentProofUi";

export { GEM_PAYMENT_PROOF_MAX_MB, GEM_PAYMENT_PROOF_ACCEPT, gemPaymentProofOpenHref } from "@/lib/gemPaymentProofUi";

export const GEM_PAYMENT_PROOF_MAX_BYTES = GEM_PAYMENT_PROOF_MAX_MB * 1024 * 1024;

/** PNG, PDF, JPEG/JPG — GEM payment follow-up document uploads. */
export const GEM_PAYMENT_PROOF_PARSE_OPTIONS = {
  maxFileSize: GEM_PAYMENT_PROOF_MAX_BYTES,
  allowedExt: [".jpg", ".jpeg", ".png", ".pdf"],
  allowedMime: [
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "application/pdf",
    "application/x-pdf",
    "application/octet-stream",
  ],
  uploadDir: path.join(process.cwd(), ".tmp", "gem-payment-uploads"),
};
