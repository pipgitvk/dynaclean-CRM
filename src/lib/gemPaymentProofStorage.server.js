import fs from "fs/promises";
import path from "path";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export function isGemPaymentProofCloudinaryEnabled() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim(),
  );
}

function cloudinaryPublicIdFromUrl(fileUrl) {
  try {
    const urlObj = new URL(fileUrl);
    const parts = urlObj.pathname.split("/");
    const versionIndex = parts.findIndex((p) => /^v\d+$/.test(p));
    if (versionIndex === -1 || versionIndex >= parts.length - 1) return null;
    return parts
      .slice(versionIndex + 1)
      .join("/")
      .replace(/\.[^/.]+$/, "");
  } catch {
    return null;
  }
}

/** Remove Cloudinary object or legacy local upload under /uploads/. */
export async function deleteStoredGemPaymentProof(fileUrl) {
  if (!fileUrl) return;
  const value = String(fileUrl);

  if (value.includes("cloudinary.com")) {
    if (!isGemPaymentProofCloudinaryEnabled()) return;
    const publicId = cloudinaryPublicIdFromUrl(value);
    if (!publicId) return;
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
    } catch {
      /* try raw (PDF) */
    }
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: "raw" });
    } catch (err) {
      console.error("[deleteStoredGemPaymentProof] Cloudinary:", err);
    }
    return;
  }

  if (value.startsWith("/uploads/")) {
    const filePath = path.join(process.cwd(), "public", value);
    await fs.unlink(filePath).catch((err) => {
      console.error("[deleteStoredGemPaymentProof] local file:", filePath, err);
    });
  }
}

function mimeFromParsedFile(file) {
  if (typeof file?.mimetype === "string" && file.mimetype) return file.mimetype;
  const ext = path.extname(file?.originalFilename || "").toLowerCase();
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  return "application/octet-stream";
}

export async function uploadGemPaymentProofToCloudinary(file, folder) {
  if (!isGemPaymentProofCloudinaryEnabled()) {
    throw new Error("Cloudinary is not configured.");
  }
  const filepath = file?.filepath || file?.filePath;
  const originalFilename = file?.originalFilename || file?.newFilename;
  if (!filepath || !originalFilename) {
    throw new Error("File is missing or invalid");
  }

  const originalName = String(originalFilename);
  const mime = mimeFromParsedFile(file);
  const ext = path.extname(originalName).toLowerCase();
  const isPdf = mime === "application/pdf" || ext === ".pdf";
  const resourceType = isPdf ? "raw" : "image";
  const safeBase =
    path
      .basename(originalName, path.extname(originalName))
      .replace(/[^\w.\-]+/g, "_")
      .slice(0, 80) || "payment-proof";
  const publicId = isPdf
    ? `${safeBase}_${Date.now()}.pdf`
    : `${safeBase}_${Date.now()}`;

  const buffer = await fs.readFile(filepath);

  try {
    const secureUrl = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: String(folder || "gem_crm/payment_followups"),
          public_id: publicId,
          resource_type: resourceType,
          overwrite: false,
        },
        (error, result) => {
          if (error) reject(error);
          else if (!result?.secure_url) reject(new Error("Cloudinary did not return a file URL."));
          else resolve(result.secure_url);
        },
      );
      stream.end(buffer);
    });

    return secureUrl;
  } finally {
    await fs.unlink(filepath).catch(() => {});
  }
}