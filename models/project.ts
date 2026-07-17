import { Schema, model, models, type InferSchemaType } from "mongoose";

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
    liveUrl: String,
    containerPort: Number,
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

export const Project =
  models.Project ?? model("Project", projectSchema, "projects");
