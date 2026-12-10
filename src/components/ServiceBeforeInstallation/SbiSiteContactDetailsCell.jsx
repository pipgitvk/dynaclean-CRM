import { effectiveSiteContactDetailsForDisplay } from "@/lib/serviceBeforeInstallationWpList";

export function siteContactDetailsExportLine(row, options = {}) {
  const { name, contact, designation, email } = effectiveSiteContactDetailsForDisplay(
    row,
    options,
  );
  return [
    name ? `Name: ${name}` : "",
    contact ? `Contact: ${contact}` : "",
    designation ? `Designation: ${designation}` : "",
    email ? `Email: ${email}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export default function SbiSiteContactDetailsCell({
  row,
  submittedOnly = false,
  textClassName = "text-sm leading-snug text-slate-800",
  wrapClassName = "min-w-[9rem] max-w-[14rem] space-y-1",
}) {
  const { name, contact, designation, email } = effectiveSiteContactDetailsForDisplay(row, {
    submittedOnly,
  });
  if (!name && !contact && !designation && !email) {
    return <span className="text-slate-400">—</span>;
  }
  const line = (label, value) =>
    value ? (
      <div className={textClassName}>
        <span className="text-xs font-semibold text-slate-500">{label}</span>
        <span className="mx-1 text-slate-400">:</span>
        <span
          className={`font-medium text-slate-900 ${label === "Contact" ? "tabular-nums" : ""} ${label === "Email" ? "break-all" : ""}`}
        >
          {value}
        </span>
      </div>
    ) : null;
  return (
    <div className={wrapClassName}>
      {line("Name", name)}
      {line("Contact", contact)}
      {line("Designation", designation)}
      {line("Email", email)}
    </div>
  );
}