
import mongoose from "mongoose";

const googleNonceSchema = new mongoose.Schema(
  {
    nonceHash: {
      type: String,
      required: true,
      unique: true,
    },

    browserChallengeHash: {
      type: String,
      required: true,
      select: false,
    },

    purpose: {
      type: String,
      enum: ["login", "link"],
      required: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    expiresAt: {
      type: Date,
      required: true,
      expires: 0,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model(
  "GoogleNonce",
  googleNonceSchema
);
