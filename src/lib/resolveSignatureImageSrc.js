/** Normalize DB signature value → browser-usable image URL (filename, path, data URL, or absolute URL). */
export function resolveSignatureImageSrc(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return "";

  if (value.startsWith("data:") || /^https?:\/\//i.test(value)) {
    return value;
  }

  if (value.startsWith("/")) return value;
  if (value.startsWith("signatures/")) return `/${value}`;

  return `/signatures/${value}`;
}

/**
 * Ordered fallbacks for <img src> when local /signatures/ or CDN paths differ by host.
 */
export function signatureDisplayCandidates(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return [""];

  if (value.startsWith("data:")) return [value];

  const ordered = [];
  const push = (url) => {
    const u = String(url ?? "").trim();
    if (u && !ordered.includes(u)) ordered.push(u);
  };

  const primary = resolveSignatureImageSrc(value);
  push(primary);

  if (typeof window !== "undefined" && primary.startsWith("/")) {
    try {
      push(new URL(primary, window.location.origin).href);
    } catch {
      /* ignore */
    }
  }

  const filename = value.includes("/") ? value.split("/").pop() : value;
  if (filename && !filename.startsWith("data:")) {
    const enc = encodeURIComponent(filename);
    push(`https://app.dynacleanindustries.com/signatures/${enc}`);
    push(`https://service.dynacleanindustries.com/signatures/${enc}`);
  }

  if (/^https?:\/\//i.test(value)) push(value);

  ordered.push("");
  return ordered;
}