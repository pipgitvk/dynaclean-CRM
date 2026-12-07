const STATE_BADGE_CLASSES = [
  "border-pink-300 bg-pink-100 text-pink-900",
  "border-violet-300 bg-violet-100 text-violet-900",
  "border-cyan-300 bg-cyan-100 text-cyan-900",
  "border-amber-300 bg-amber-100 text-amber-900",
  "border-emerald-300 bg-emerald-100 text-emerald-900",
  "border-rose-300 bg-rose-100 text-rose-900",
  "border-indigo-300 bg-indigo-100 text-indigo-900",
  "border-teal-300 bg-teal-100 text-teal-900",
  "border-orange-300 bg-orange-100 text-orange-900",
  "border-lime-300 bg-lime-100 text-lime-900",
  "border-sky-300 bg-sky-100 text-sky-900",
  "border-fuchsia-300 bg-fuchsia-100 text-fuchsia-900",
];

function hashStateName(state) {
  let h = 0;
  const s = String(state || "")
    .trim()
    .toLowerCase();
  for (let i = 0; i < s.length; i += 1) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

/** Stable badge colours per state name (same state → same colour). */
export function sbiStateBadgeClass(state) {
  const label = String(state || "").trim();
  if (!label) return "";
  const idx = hashStateName(label) % STATE_BADGE_CLASSES.length;
  return STATE_BADGE_CLASSES[idx];
}