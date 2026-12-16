/** Machine-reports detail page (Machine Follow-up → view on serial). */
export function sbiMachineReportsHref(dashboardBase, serialNumber) {
  const serial = String(serialNumber ?? "").trim();
  const base = String(dashboardBase ?? "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  if (!serial || !base) return null;
  return `/${base}/service-before-installation/machine-reports/${encodeURIComponent(serial)}`;
}