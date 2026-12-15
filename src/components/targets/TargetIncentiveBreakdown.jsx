import {
  buildIncentiveCalculationLines,
  formatInrWhole,
} from "@/lib/salesTargetIncentive";

export default function TargetIncentiveBreakdown({
  completion,
  loading,
  compact = false,
}) {
  if (loading) {
    return <span className="text-gray-400">…</span>;
  }
  if (!completion) {
    return <span className="text-gray-400">—</span>;
  }

  const built = buildIncentiveCalculationLines(completion);
  if (!built) return <span className="text-gray-400">—</span>;

  const { lines, eligible, incentive } = built;

  if (compact) {
    return (
      <span
        className={
          eligible
            ? "font-semibold text-emerald-700"
            : "text-xs font-medium text-gray-500"
        }
      >
        {eligible
          ? formatInrWhole(incentive)
          : lines[lines.length - 1]?.value || "Incentive not eligible"}
      </span>
    );
  }

  return (
    <div className="mx-auto max-w-[20rem] space-y-1 text-left text-[11px] leading-snug text-gray-700">
      {lines.map((line) => (
        <div key={line.label}>
          <span className="font-semibold text-gray-600">{line.label}: </span>
          <span
            className={
              line.emphasis === "ok"
                ? "font-semibold text-emerald-800"
                : line.emphasis === "muted"
                  ? "font-medium text-gray-500"
                  : "text-gray-800"
            }
          >
            {line.value}
          </span>
        </div>
      ))}
    </div>
  );
}