export const MACHINE_FOLLOWUP_ACTION_OPTIONS = [
  "Call",
  "Message",
  "Site visit",
];

export function isAllowedMachineFollowupAction(value) {
  const s = String(value || "").trim();
  return MACHINE_FOLLOWUP_ACTION_OPTIONS.includes(s);
}