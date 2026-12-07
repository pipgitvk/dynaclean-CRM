/**
 * Do not run node-cron during `next build`. Build workers import routes/libs;
 * minute-level crons + DB keep the event loop alive and can hang the build
 * after static page generation.
 */

export function isNextProductionBuild() {
  if (process.env.NEXT_PHASE === "phase-production-build") return true;
  if (process.env.npm_lifecycle_event === "build") return true;
  return false;
}

export function shouldScheduleAppCrons() {
  if (isNextProductionBuild()) return false;
  if (process.env.NEXT_RUNTIME === "edge") return false;
  return true;
}

const GLOBAL_SCHEDULED_KEY = "__appCronsScheduled__";

/** Crons started from instrumentation (once per production server process). */
export function scheduleInstrumentationCronsOnce() {
  if (globalThis[GLOBAL_SCHEDULED_KEY]) return;
  if (!shouldScheduleAppCrons()) return;

  globalThis[GLOBAL_SCHEDULED_KEY] = true;

  void import("./recurringTaskCron.js").then((mod) => {
    mod.startRecurringTaskCron();
  });
  void import("./attendanceAutoCheckoutCron.js").then((mod) => {
    mod.startAttendanceAutoCheckoutCron();
  });
  void import("./machineAttendanceSyncCron.js").then((mod) => {
    mod.startMachineAttendanceSyncCron();
  });
}