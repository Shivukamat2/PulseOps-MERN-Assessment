import cron from "node-cron";
import Monitor from "../models/Monitor.js";
import {
  runMonitorCheck,
  waitForActiveChecks,
} from "../services/monitoring.service.js";

const SCHEDULE_EXPRESSION = "*/15 * * * * *";
const MAX_DUE_MONITORS_PER_TICK = 100;

let scheduledTask;
let schedulerStopped = true;
let activeTick;

async function runSchedulerTick() {
  if (schedulerStopped || activeTick) {
    return activeTick;
  }

  const tick = (async () => {
    try {
      const dueMonitors = await Monitor.find({
        isActive: true,
        nextCheckAt: { $lte: new Date() },
      })
        .select("_id")
        .sort({ nextCheckAt: 1 })
        .limit(MAX_DUE_MONITORS_PER_TICK)
        .lean();

      if (schedulerStopped) {
        return;
      }

      const results = await Promise.allSettled(
        dueMonitors.map((monitor) =>
          Promise.resolve().then(() => runMonitorCheck(monitor._id)),
        ),
      );

      for (const result of results) {
        if (
          result.status === "rejected" &&
          result.reason?.statusCode !== 503
        ) {
          console.error("A scheduled monitor check failed.");
        }
      }
    } catch {
      console.error("Monitor scheduler tick failed.");
    }
  })();

  activeTick = tick.finally(() => {
    activeTick = undefined;
  });

  return activeTick;
}

export function startMonitoringScheduler() {
  if (scheduledTask) {
    return;
  }

  schedulerStopped = false;
  scheduledTask = cron.schedule(
    SCHEDULE_EXPRESSION,
    () => runSchedulerTick(),
    { noOverlap: true },
  );
  void runSchedulerTick();
}

export function stopMonitoringScheduler() {
  schedulerStopped = true;
  scheduledTask?.stop();
  scheduledTask = undefined;
}

export async function waitForMonitoringIdle() {
  if (activeTick) {
    await activeTick;
  }

  await waitForActiveChecks();
}
