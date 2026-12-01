export const BID_DOCUMENT_MAX_FILE_SIZE_MB = 20;
export const BID_DOCUMENT_MAX_FILE_SIZE =
  BID_DOCUMENT_MAX_FILE_SIZE_MB * 1024 * 1024;

export const BID_DOCUMENT_PARSE_OPTIONS = {
  multiples: true,
  maxFileSize: BID_DOCUMENT_MAX_FILE_SIZE,
  maxTotalFileSize: BID_DOCUMENT_MAX_FILE_SIZE * 5,
  allowedExt: [".jpg", ".jpeg", ".png", ".pdf", ".doc", ".docx"],
  allowedMime: [
    "image/jpeg",
    "image/png",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
};

function fileNameFromUrl(url, fallback) {
  const raw = (url || "").split("?")[0].split("/").pop() || fallback;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function toDoc(item, index) {
  if (!item) return null;
  if (typeof item === "string") {
    const url = item.trim();
    if (!url) return null;
    return { url, name: fileNameFromUrl(url, `Document ${index + 1}`) };
  }
  if (typeof item === "object" && item.url) {
    return {
      url: item.url,
      name: item.name || fileNameFromUrl(item.url, `Document ${index + 1}`),
    };
  }
  return null;
}

export function parseBidDocuments(value) {
  if (!value) return [];

  if (Array.isArray(value)) {
    return value.map(toDoc).filter(Boolean);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map(toDoc).filter(Boolean);
      } catch {
        // fall through to legacy single-path handling
      }
    }
    return [toDoc(trimmed, 0)].filter(Boolean);
  }

  return [];
}

export function stringifyBidDocuments(docs) {
  const parsed = parseBidDocuments(docs);
  if (parsed.length === 0) return null;
  return JSON.stringify(parsed);
}

export function normalizeFormidableFiles(fileOrArray) {
  if (!fileOrArray) return [];
  return Array.isArray(fileOrArray) ? fileOrArray.filter(Boolean) : [fileOrArray];
}

export const BID_DOCUMENT_ACCEPT = BID_DOCUMENT_PARSE_OPTIONS.allowedExt.join(",");

export function bidDocumentCount(bid) {
  if (!bid) return 0;
  return (
    parseBidDocuments(bid.bid_documents || bid.bid_document).length +
    parseBidDocuments(bid.product_upload_document).length +
    parseBidDocuments(bid.document_prepared_document).length
  );
}

export function openBidDocumentUrl(filePath) {
  if (!filePath) return;
  if (filePath.includes("cloudinary.com")) {
    const proxyUrl = `/api/cloudinary-proxy?url=${encodeURIComponent(filePath)}`;
    window.open(proxyUrl, "_blank", "noopener,noreferrer");
  } else {
    window.open(filePath, "_blank", "noopener,noreferrer");
  }
}

/** Preview a local File before upload (new bid / pending list). */
export function openPendingBidFile(file) {
  if (!file || typeof File === "undefined" || !(file instanceof File)) return;
  const url = URL.createObjectURL(file);
  const name = String(file.name || "").toLowerCase();
  const isPdf = file.type === "application/pdf" || name.endsWith(".pdf");
  const isImage = file.type.startsWith("image/") || /\.(jpe?g|png|gif|webp)$/i.test(name);

  if (isPdf || isImage) {
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
    return;
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = file.name || "document";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
