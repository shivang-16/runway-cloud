import { Schema, model, models, type InferSchemaType } from "mongoose";

const deploymentLogSchema = new Schema(
  {
    timestamp: { type: Date, default: Date.now },
    level: {
      type: String,
      enum: ["info", "success", "warn", "error"],
      default: "info",
    },
    message: { type: String, required: true },
  },
  { _id: false },
);

const deploymentSchema = new Schema(
  {
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    clerkId: {
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["queued", "running", "success", "failed"],
      default: "queued",
      index: true,
    },
    buildStrategy: {
      type: String,
      enum: ["docker", "buildpack", "unknown"],
      default: "unknown",
    },
    detectedLanguage: String,
    detectedFramework: String,
    hasDockerfile: { type: Boolean, default: false },
    logs: [deploymentLogSchema],
    uthoCloudId: String,
    uthoHostname: String,
    containerPort: Number,
    containerName: String,
    liveUrl: String,
    error: String,
    startedAt: Date,
    completedAt: Date,
  },
  { timestamps: true },
);

export type DeploymentDocument = InferSchemaType<typeof deploymentSchema> & {
  _id: Schema.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const Deployment =
  models.Deployment ??
  model("Deployment", deploymentSchema, "deployments");
