import { Schema, model, models, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    clerkId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      index: true,
    },
    firstName: String,
    lastName: String,
    imageUrl: String,
    github: {
      id: { type: Number, index: true },
      username: { type: String, index: true },
      avatarUrl: String,
      profileUrl: String,
      connectedAt: Date,
      scopes: [String],
    },
  },
  { timestamps: true },
);

export type UserDocument = InferSchemaType<typeof userSchema> & {
  _id: Schema.Types.ObjectId;
};

export const User =
  models.User ?? model("User", userSchema, "users");
