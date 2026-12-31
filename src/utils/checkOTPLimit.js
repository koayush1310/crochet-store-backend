
import OTPRequestLimit from "../models/OTPRequestLimit.js";

const MAX_REQUESTS = 5;
const WINDOW_MS = 60 * 60 * 1000;

const checkOTPLimit = async (email, purpose) => {
  const normalizedEmail =
    email.trim().toLowerCase();

  const now = new Date();

  const expiresAt = new Date(
    now.getTime() + WINDOW_MS
  );

  const filter = {
    email: normalizedEmail,
    purpose,
  };

  // Initialize the rate-limit record if missing
  try {
    await OTPRequestLimit.updateOne(
      filter,
      {
        $setOnInsert: {
          email: normalizedEmail,
          purpose,
          count: 0,
          windowStartedAt: now,
          expiresAt,
        },
      },
      {
        upsert: true,
      }
    );

  } catch (error) {
    // Another concurrent request may have
    // created the same record.
    if (error.code !== 11000) {
      throw error;
    }
  }

  // Reset an expired rate-limit window
  await OTPRequestLimit.updateOne(
    {
      ...filter,
      expiresAt: { $lte: now },
    },
    {
      $set: {
        count: 0,
        windowStartedAt: now,
        expiresAt,
      },
    }
  );

  // Atomically reserve one OTP sending request
  const record =
    await OTPRequestLimit.findOneAndUpdate(
      {
        ...filter,
        count: { $lt: MAX_REQUESTS },
        expiresAt: { $gt: now },
      },
      {
        $inc: {
          count: 1,
        },
      },
      {
        new: true,
      }
    );

  if (!record) {
    const existing =
      await OTPRequestLimit.findOne(filter);

    const retryAfter = existing
      ? Math.max(
          1,
          Math.ceil(
            (existing.expiresAt.getTime() -
              Date.now()) / 1000
          )
        )
      : 1;

    return {
      allowed: false,
      remaining: 0,
      retryAfter,
    };
  }

  return {
    allowed: true,
    remaining: MAX_REQUESTS - record.count,
    retryAfter: 0,
  };
};

export default checkOTPLimit;
