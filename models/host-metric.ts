import mongoose, { Schema, type InferSchemaType } from "mongoose";

const hostMetricSchema = new Schema(
  {
    cloudId: {
      type: String,
      required: true,
      index: true,
    },
    at: {
      type: Number,
      required: true,
      index: true,
    },
    cpuPercent: { type: Number, required: true },
    memoryPercent: { type: Number, required: true },
    memUsedMb: { type: Number, default: 0 },
    memTotalMb: { type: Number, default: 0 },
    diskUsedPercent: { type: Number, default: 0 },
    diskUsedGb: { type: Number, default: 0 },
    diskTotalGb: { type: Number, default: 0 },
    netRxBps: { type: Number, default: 0 },
    netTxBps: { type: Number, default: 0 },
    netRxPps: { type: Number, default: 0 },
    netTxPps: { type: Number, default: 0 },
    diskReadBps: { type: Number, default: 0 },
    diskWriteBps: { type: Number, default: 0 },
    /** Raw counters so the next sample can compute rates across serverless invokes */
    counters: {
      netRx: Number,
      netTx: Number,
      netRxPackets: Number,
      netTxPackets: Number,
      diskReadSectors: Number,
      diskWriteSectors: Number,
    },
    source: {
      type: String,
      enum: ["live", "estimated", "utho"],
      default: "live",
    },
  },
  { timestamps: false },
);

hostMetricSchema.index({ cloudId: 1, at: -1 });

export type HostMetricDocument = InferSchemaType<typeof hostMetricSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const HostMetric =
  mongoose.models.HostMetric ||
  mongoose.model("HostMetric", hostMetricSchema);
