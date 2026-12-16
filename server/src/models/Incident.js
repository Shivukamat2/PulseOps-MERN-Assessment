import mongoose from "mongoose";

const incidentSchema = new mongoose.Schema(
  {
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Monitor",
      required: true,
    },
    cause: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    resolvedAt: {
      type: Date,
      default: null,
      validate: {
        validator(value) {
          return value === null || value >= this.startedAt;
        },
        message: "Recovery time cannot be earlier than the incident start time.",
      },
    },
  },
  { timestamps: true },
);

incidentSchema.index({ monitorId: 1, startedAt: -1 });
incidentSchema.index(
  { monitorId: 1 },
  {
    unique: true,
    partialFilterExpression: { resolvedAt: null },
    name: "one_unresolved_incident_per_monitor",
  },
);

const Incident =
  mongoose.models.Incident || mongoose.model("Incident", incidentSchema);

export default Incident;
