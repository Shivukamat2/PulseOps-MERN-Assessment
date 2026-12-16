import mongoose from "mongoose";
import CheckResult from "../models/CheckResult.js";
import Incident from "../models/Incident.js";
import Monitor from "../models/Monitor.js";
import AppError from "../utils/AppError.js";

const SETTINGS_FIELDS = [
  "url",
  "intervalSec",
  "timeoutMs",
  "method",
  "expectedStatus",
];

export async function createMonitor(monitorData) {
  return Monitor.create(monitorData);
}

export async function listMonitors({ page, limit }) {
  const skip = (page - 1) * limit;
  const [monitors, total] = await Promise.all([
    Monitor.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
    Monitor.countDocuments(),
  ]);

  return {
    monitors,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getMonitorById(id) {
  const monitor = await Monitor.findById(id);

  if (!monitor) {
    throw new AppError(404, "Monitor not found.");
  }

  return monitor;
}

export async function updateMonitor(id, updates) {
  const currentMonitor = await Monitor.findById(id);

  if (!currentMonitor) {
    throw new AppError(404, "Monitor not found.");
  }

  const settingsChanged = SETTINGS_FIELDS.some(
    (field) =>
      Object.hasOwn(updates, field) && updates[field] !== currentMonitor[field],
  );
  const activated = updates.isActive === true && !currentMonitor.isActive;
  const updateData = { ...updates };

  if (settingsChanged) {
    const intervalSec = updates.intervalSec ?? currentMonitor.intervalSec;
    updateData.nextCheckAt = new Date(Date.now() + intervalSec * 1000);
  } else if (activated) {
    updateData.nextCheckAt = new Date();
  }

  const monitor = await Monitor.findByIdAndUpdate(id, updateData, {
    returnDocument: "after",
    runValidators: true,
  });

  if (!monitor) {
    throw new AppError(404, "Monitor not found.");
  }

  return monitor;
}

export async function deleteMonitor(id) {
  const session = await mongoose.startSession();
  let deletedMonitor;

  try {
    await session.withTransaction(async () => {
      const monitor = await Monitor.findById(id).session(session);

      if (!monitor) {
        throw new AppError(404, "Monitor not found.");
      }

      await CheckResult.deleteMany({ monitorId: id }).session(session);
      await Incident.deleteMany({ monitorId: id }).session(session);
      await Monitor.deleteOne({ _id: id }).session(session);
      deletedMonitor = monitor;
    });
  } finally {
    await session.endSession();
  }

  return deletedMonitor;
}
