import mongoose from "mongoose";

const monitorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    url: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator(value) {
          try {
            const parsedUrl = new URL(value);
            return (
              ["http:", "https:"].includes(parsedUrl.protocol) &&
              !parsedUrl.username &&
              !parsedUrl.password
            );
          } catch {
            return false;
          }
        },
        message: "URL must be a valid HTTP or HTTPS URL without embedded credentials.",
      },
    },
    intervalSec: {
      type: Number,
      required: true,
      default: 300,
      min: 30,
      max: 3600,
      validate: {
        validator: Number.isInteger,
        message: "Monitoring interval must be a whole number of seconds.",
      },
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    nextCheckAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    timeoutMs: {
      type: Number,
      required: true,
      default: 10000,
      min: 1000,
      max: 30000,
      validate: {
        validator: Number.isInteger,
        message: "Timeout must be a whole number of milliseconds.",
      },
    },
    method: {
      type: String,
      required: true,
      enum: ["GET", "HEAD"],
      default: "GET",
    },
    expectedStatus: {
      type: Number,
      required: true,
      default: 200,
      min: 100,
      max: 599,
      validate: {
        validator: Number.isInteger,
        message: "Expected status code must be a whole number.",
      },
    },
    currentStatus: {
      type: String,
      required: true,
      enum: ["unknown", "up", "down"],
      default: "unknown",
    },
    consecutiveFailures: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Consecutive failures must be a non-negative whole number.",
      },
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  { timestamps: true },
);

monitorSchema.index({ isActive: 1, nextCheckAt: 1 });

const Monitor =
  mongoose.models.Monitor || mongoose.model("Monitor", monitorSchema);

export default Monitor;
