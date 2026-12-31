
import mongoose from "mongoose";

const otpRequestLimitSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    purpose: {
      type: String,
      enum: ["registration", "password-reset"],
      required: true,
    },

    count: {
      type: Number,
      default: 0,
      required: true,
    },

    windowStartedAt: {
      type: Date,
      required: true,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

otpRequestLimitSchema.index(
  { email: 1, purpose: 1 },
  { unique: true }
);

otpRequestLimitSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

export default mongoose.model(
  "OTPRequestLimit",
  otpRequestLimitSchema
);
