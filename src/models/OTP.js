
import mongoose from "mongoose";

const otpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    otpHash: {
      type: String,
      required: true,
      select: false,
    },

    challengeHash: {
      type: String,
      required: true,
      select: false,
    },

    purpose: {
      type: String,
      enum: ["registration", "password-reset"],
      required: true,
    },

    attempts: {
      type: Number,
      default: 0,
    },

    sendCount: {
      type: Number,
      default: 1,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    lastSentAt: {
      type: Date,
      default: Date.now,
    },

    verified: {
      type: Boolean,
      default: false,
    },

    resetTokenHash: {
      type: String,
      select: false,
    },

    resetTokenExpiresAt: {
      type: Date,
    },

    resetTokenUsed: {
      type: Boolean,
      default: false,
    },

    resetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    resetUserVersion: {
      type: Number,
    },

    registrationData: {
      name: String,
      phone: String,
      passwordHash: {
        type: String,
        select: false,
      },
    },
  },
  {
    timestamps: true,
  }
);

otpSchema.index(
  { email: 1, purpose: 1 },
  { unique: true }
);

otpSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

export default mongoose.model("OTP", otpSchema);
