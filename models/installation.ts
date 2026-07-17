import { Schema, model, models, type InferSchemaType } from "mongoose";

/**
 * GitHub App installations — populated when a user installs the Runway
 * GitHub App on their account or organization (phase 2).
 *
 * OAuth sign-in alone does NOT create an installation record; that flow
 * only updates the User.github fields.
 */
const installationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    clerkId: {
      type: String,
      required: true,
      index: true,
    },
    installationId: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },
    accountLogin: {
      type: String,
      required: true,
    },
    accountType: {
      type: String,
      enum: ["User", "Organization"],
      required: true,
    },
    githubAccountId: {
      type: Number,
      required: true,
    },
    repositorySelection: {
      type: String,
      enum: ["all", "selected"],
      default: "all",
    },
    status: {
      type: String,
      enum: ["active", "suspended", "deleted"],
      default: "active",
    },
    installedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

export type InstallationDocument = InferSchemaType<typeof installationSchema> & {
  _id: Schema.Types.ObjectId;
};

export const Installation =
  models.Installation ??
  model("Installation", installationSchema, "installations");
