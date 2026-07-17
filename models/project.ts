import mongoose, { Schema, type InferSchemaType } from "mongoose";

const envVarSchema = new Schema(
  {
    key: { type: String, required: true },
    value: { type: String, default: "" },
  },
  { _id: false },
);

const projectSchema = new Schema(
  {
    clerkId: {
      type: String,
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    slug: {
      type: String,
      required: true,
    },
    githubRepoId: {
      type: Number,
      required: true,
      index: true,
    },
    repoFullName: {
      type: String,
      required: true,
    },
    repoUrl: {
      type: String,
      required: true,
    },
    defaultBranch: {
      type: String,
      default: "main",
    },
    /** Repo-relative app path, e.g. "./" or "apps/web" */
    rootDirectory: {
      type: String,
      default: "./",
    },
    frameworkPreset: {
      type: String,
      default: "Auto",
    },
    buildCommand: {
      type: String,
      default: "",
    },
    installCommand: {
      type: String,
      default: "",
    },
    outputDirectory: {
      type: String,
      default: "",
    },
    envVars: {
      type: [envVarSchema],
      default: [],
    },
    liveUrl: String,
    /** Host port published on the shared VM (3001, 3002, …) */
    containerPort: Number,
    /**
     * Port the app listens on *inside* the container.
     * null/undefined = auto (EXPOSE → PORT env → 3000).
     */
    appPort: Number,
    containerName: String,
    runtimeCloudId: String,
    uthoCloudId: String,
    uthoHostname: String,
    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
    },
  },
  { timestamps: true },
);

projectSchema.index({ clerkId: 1, slug: 1 }, { unique: true });

export type ProjectDocument = InferSchemaType<typeof projectSchema> & {
  _id: Schema.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

// Next.js HMR can keep a stale Project model without newer fields like envVars.
// Always recompile against the latest schema so $set.envVars is not stripped.
if (mongoose.models.Project) {
  delete mongoose.models.Project;
}

export const Project = mongoose.model("Project", projectSchema, "projects");
