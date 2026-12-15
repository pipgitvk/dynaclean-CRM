import cron from "node-cron";
import { applyAutomaticCheckouts } from "@/lib/attendanceAutoCheckout";
import { shouldScheduleAppCrons } from "@/lib/cron/appCronRuntime";
import { getISTDateString } from "@/lib/istDateTime";

const GLOBAL_KEY = "__attendanceAutoCheckoutCronStarted__";
const GLOBAL_CRON_JOB_KEY = "__attendanceAutoCheckoutCronJob__";

export async function startAttendanceAutoCheckoutCron() {
  if (!shouldScheduleAppCrons()) return;
  if (global[GLOBAL_KEY]) {
    return;
  }

  if (global[GLOBAL_CRON_JOB_KEY]) {
    global[GLOBAL_CRON_JOB_KEY].stop();
  }

  const cronJob = cron.schedule("* * * * *", async () => {
    try {
      const todayIst = getISTDateString();
      const updated = await applyAutomaticCheckouts(undefined, {
        fromDate: todayIst,
        toDate: todayIst,
      });
      if (updated > 0) {
        console.log(`✅ Auto checkout applied for ${updated} attendance row(s)`);
      }
    } catch (err) {
      console.error("❌ Attendance auto-checkout cron failed:", err);
    }
  });

  global[GLOBAL_KEY] = true;
  global[GLOBAL_CRON_JOB_KEY] = cronJob;
  console.log(
    "✅ Attendance auto check-out cron (9:00 PM IST when employee checked in; absent days unchanged)"
  );
}
