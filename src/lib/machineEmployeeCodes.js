/**
 * Machine / biometric emp_code values on rep_list.machine_code (comma-separated).
 */

export function parseMachineEmployeeCodes(raw) {
  if (raw == null || raw === "") return [];
  return [
    ...new Set(
      String(raw)
        .split(/[,;/|]+/)
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  ];
}

/** Normalize user input before save (e.g. "61, 62" → "61, 62"). */
export function formatMachineEmployeeCodesForStorage(raw) {
  const codes = parseMachineEmployeeCodes(raw);
  if (!codes.length) return null;
  return codes.join(", ");
}

export function addParsedMachineCodesToSet(targetSet, raw) {
  for (const code of parseMachineEmployeeCodes(raw)) {
    targetSet.add(code);
  }
}

export function primaryMachineEmployeeCode(raw) {
  return parseMachineEmployeeCodes(raw)[0] ?? null;
}