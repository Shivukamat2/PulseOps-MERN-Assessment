import mongoose from "mongoose";

const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60;

const checkResultSchema = new mongoose.Schema(
  {
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Monitor",
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: ["up", "down"],
    },
    statusCode: {
      type: Number,
      default: null,
      min: 100,
      max: 599,
      validate: {
        validator: (value) => value === null || Number.isInteger(value),
        message: "HTTP status code must be a whole number.",
      },
    },
    responseTimeMs: {
      type: Number,
      default: null,
      min: 0,
      validate: {
        validator: (value) =>
          value === null || (Number.isFinite(value) && value >= 0),
        message: "Response time must be a non-negative number of milliseconds.",
      },
    },
    error: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    checkedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { timestamps: true },
);

checkResultSchema.index({ monitorId: 1, checkedAt: -1 });
checkResultSchema.index(
  { checkedAt: 1 },
  { expireAfterSeconds: THIRTY_DAYS_IN_SECONDS },
);

const CheckResult =
  mongoose.models.CheckResult ||
  mongoose.model("CheckResult", checkResultSchema);

export default CheckResult;
