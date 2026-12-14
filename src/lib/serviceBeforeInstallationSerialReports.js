/** Serial-reports detail page (Service Before Installation hub). */
export function sbiSerialReportsHref(dashboardBase, serialNumber) {
  const serial = String(serialNumber ?? "").trim();
  const base = String(dashboardBase ?? "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  if (!serial || !base) return null;
  return `/${base}/service-before-installation/serial-reports/${encodeURIComponent(serial)}`;
}