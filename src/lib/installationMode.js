export const INSTALLATION_MODE_VIDEO_CALL = "video_call";
export const INSTALLATION_MODE_SITE_VISIT = "site_visit";

export const INSTALLATION_MODE_OPTIONS = [
  { value: INSTALLATION_MODE_VIDEO_CALL, label: "By Video Call" },
  { value: INSTALLATION_MODE_SITE_VISIT, label: "By Site Visit" },
];

export function normalizeInstallationMode(value) {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (raw === INSTALLATION_MODE_VIDEO_CALL || raw === "by_video_call") {
    return INSTALLATION_MODE_VIDEO_CALL;
  }
  if (raw === INSTALLATION_MODE_SITE_VISIT || raw === "by_site_visit") {
    return INSTALLATION_MODE_SITE_VISIT;
  }
  return "";
}

export function installationModeLabel(value) {
  const key = normalizeInstallationMode(value);
  const opt = INSTALLATION_MODE_OPTIONS.find((o) => o.value === key);
  return opt?.label || "";
}