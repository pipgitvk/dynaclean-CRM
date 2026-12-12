/** @deprecated Import from attendanceRulesAsOfDateCore (client-safe) or attendanceRulesAsOfDateServer (DB). */
export {
  buildAttendanceRulesShapeAsOf,
  attendanceRulesForPayrollLog,
  attachEvaluationRulesToRows,
} from "@/lib/attendanceRulesAsOfDateCore";

export { loadAttendanceRulesHistoryIndex } from "@/lib/attendanceRulesAsOfDateServer";