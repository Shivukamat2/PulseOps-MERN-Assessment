import CheckResult from "../models/CheckResult.js";
import Incident from "../models/Incident.js";
import Monitor from "../models/Monitor.js";
import AppError from "../utils/AppError.js";
import { runHttpCheck } from "./httpCheck.service.js";

const MAX_ACTIVE_CHECKS = 5;

export function getConsecutiveFailureCount(monitor, status) {
  return status === "down" ? (monitor.consecutiveFailures ?? 0) + 1 : 0;
}

export function shouldOpenIncident(status, consecutiveFailures) {
  return status === "down" && consecutiveFailures >= 2;
}

export function shouldResolveIncident(status) {
  return status === "up";
}

export function createCheckRunner(task, maxActiveChecks = MAX_ACTIVE_CHECKS) {
  const inFlightChecks = new Map();

  return {
    run(key, ...args) {
      const checkKey = String(key);
      const existingCheck = inFlightChecks.get(checkKey);

      if (existingCheck) {
        return existingCheck;
      }

      if (inFlightChecks.size >= maxActiveChecks) {
        throw new AppError(503, "Monitoring capacity is currently full.");
      }

      const checkPromise = Promise.resolve()
        .then(() => task(...args))
        .finally(() => inFlightChecks.delete(checkKey));

      inFlightChecks.set(checkKey, checkPromise);
      return checkPromise;
    },

    async waitForIdle() {
      await Promise.allSettled([...inFlightChecks.values()]);
    },

    get activeCount() {
      return inFlightChecks.size;
    },
  };
}

async function openIncidentIfNeeded(monitor, checkResult, consecutiveFailures) {
  if (!shouldOpenIncident(checkResult.status, consecutiveFailures)) {
    return;
  }

  const cause =
    checkResult.error ||
    `Expected HTTP ${monitor.expectedStatus}; received ${checkResult.statusCode}.`;

  try {
    await Incident.findOneAndUpdate(
      { monitorId: monitor._id, resolvedAt: null },
      {
        $setOnInsert: {
          monitorId: monitor._id,
          cause,
          startedAt: checkResult.checkedAt,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }
  }
}

async function resolveOpenIncident(monitorId, resolvedAt) {
  const incident = await Incident.findOne({ monitorId, resolvedAt: null });

  if (!incident) {
    return;
  }

  incident.resolvedAt = resolvedAt;
  await incident.save();
}

async function executeAndRecordCheck(monitorId) {
  const monitor = await Monitor.findById(monitorId);

  if (!monitor) {
    throw new AppError(404, "Monitor not found.");
  }

  const checkResult = await runHttpCheck(monitor);
  const [storedCheckResult] = await CheckResult.create([checkResult]);
  const consecutiveFailures = getConsecutiveFailureCount(
    monitor,
    checkResult.status,
  );
  const updatedMonitor = await Monitor.findByIdAndUpdate(
    monitor._id,
    {
      $set: {
        currentStatus: checkResult.status,
        lastCheckedAt: checkResult.checkedAt,
        nextCheckAt: new Date(
          checkResult.checkedAt.getTime() + monitor.intervalSec * 1000,
        ),
        consecutiveFailures,
      },
    },
    { returnDocument: "after", runValidators: true },
  );

  if (!updatedMonitor) {
    await CheckResult.deleteOne({ _id: storedCheckResult._id });
    throw new AppError(404, "Monitor was removed during its health check.");
  }

  if (shouldResolveIncident(checkResult.status)) {
    await resolveOpenIncident(monitor._id, checkResult.checkedAt);
  } else {
    await openIncidentIfNeeded(monitor, checkResult, consecutiveFailures);
  }

  return {
    checkResult: storedCheckResult,
    monitor: updatedMonitor,
  };
}

const checkRunner = createCheckRunner(executeAndRecordCheck);

export function runMonitorCheck(monitorId) {
  return checkRunner.run(monitorId, monitorId);
}

export function waitForActiveChecks() {
  return checkRunner.waitForIdle();
}

async function listMonitorHistory(Model, monitorId, { page, limit }, sortBy) {
  const monitorExists = await Monitor.exists({ _id: monitorId });

  if (!monitorExists) {
    throw new AppError(404, "Monitor not found.");
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Model.find({ monitorId }).sort({ [sortBy]: -1 }).skip(skip).limit(limit),
    Model.countDocuments({ monitorId }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export function listCheckHistory(monitorId, pagination) {
  return listMonitorHistory(CheckResult, monitorId, pagination, "checkedAt");
}

export function listIncidentHistory(monitorId, pagination) {
  return listMonitorHistory(Incident, monitorId, pagination, "startedAt");
}
