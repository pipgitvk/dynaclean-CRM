import { sbiStateBadgeClass } from "@/lib/sbiStateBadge";

export default function SbiStateBadge({ state, className = "" }) {
  const label = String(state ?? "").trim();
  if (!label) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <span
      className={`inline-flex max-w-full rounded-lg border px-2 py-1 text-xs font-semibold leading-snug ${sbiStateBadgeClass(label)} ${className}`.trim()}
    >
      {label}
    </span>
  );
}