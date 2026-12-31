
import crypto from "crypto";
import bcrypt from "bcryptjs";

import User from "../models/User.js";
import OTP from "../models/OTP.js";

import generateOTP from "../utils/generateOTP.js";
import hashOTP from "../utils/hashOTP.js";
import validatePassword from "../utils/validatePassword.js";
import sendEmail from "../utils/sendEmail.js";
import otpEmailTemplate from "../utils/otpEmailTemplate.js";
import checkOTPLimit from "../utils/checkOTPLimit.js";

const PURPOSE = "password-reset";

const OTP_EXPIRY = 5 * 60 * 1000;
const RESET_TOKEN_EXPIRY = 10 * 60 * 1000;
const RESEND_COOLDOWN = 60 * 1000;

const MAX_ATTEMPTS = 5;
const MAX_SENDS = 5;

const GENERIC_MESSAGE =
  "If an account exists with this email, a verification code has been sent.";

const normalizeEmail = (email) =>
  typeof email === "string"
    ? email.trim().toLowerCase()
    : "";

const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
  email.length <= 254;

const generateSecureToken = () =>
  crypto.randomBytes(32).toString("hex");

const hashToken = (token) =>
  crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

const validToken = (token) =>
  typeof token === "string" &&
  /^[a-f0-9]{64}$/.test(token);

const sendResetEmail = async (email, otp) => {
  await sendEmail({
    to: email,
    subject: "Custome & Co - Reset Your Password",
    htmlContent: otpEmailTemplate(
      otp,
      PURPOSE
    ),
  });
};

const genericResponse = (
  res,
  email,
  challenge
) =>
  res.status(200).json({
    success: true,
    message: GENERIC_MESSAGE,
    email,
    challenge,
    expiresIn: 300,
    resendAfter: 60,
  });

// ==========================================
// 1. FORGOT PASSWORD
// ==========================================

export const forgotPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);

    if (!validEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    const challenge = generateSecureToken();

    const rateLimitResult = await checkOTPLimit(
      email,
      PURPOSE
    );

    if (!rateLimitResult.allowed) {
      res.set(
        "Retry-After",
        String(rateLimitResult.retryAfter)
      );

      return res.status(429).json({
        success: false,
        message:
          "Too many recovery requests. Please try again later.",
        retryAfter: rateLimitResult.retryAfter,
      });
    }

    const user = await User.findOne({
      email,
    }).select("_id tokenVersion password");

    // Avoid revealing whether an account exists
    if (!user || !user.password) {
      return genericResponse(
        res,
        email,
        challenge
      );
    }

    const existingOTP = await OTP.findOne({
      email,
      purpose: PURPOSE,
    });

    // Do not overwrite an active recovery session
    if (
      existingOTP &&
      existingOTP.expiresAt.getTime() > Date.now()
    ) {
      return genericResponse(
        res,
        email,
        challenge
      );
    }

    await OTP.deleteOne({
      email,
      purpose: PURPOSE,
      expiresAt: { $lte: new Date() },
    });

    const otp = generateOTP();

    const otpRecord = await OTP.create({
      email,
      purpose: PURPOSE,

      otpHash: hashOTP(
        otp,
        email,
        PURPOSE
      ),

      challengeHash: hashToken(challenge),

      attempts: 0,
      sendCount: 1,

      expiresAt: new Date(
        Date.now() + OTP_EXPIRY
      ),

      lastSentAt: new Date(),

      verified: false,
      resetTokenUsed: false,

      resetUserId: user._id,

      resetUserVersion:
        user.tokenVersion ?? 0,
    });

    try {
      await sendResetEmail(email, otp);

    } catch {
      await OTP.deleteOne({
        _id: otpRecord._id,
        verified: false,
      });

      console.error(
        "Password recovery email failed"
      );
    }

    return genericResponse(
      res,
      email,
      challenge
    );

  } catch (error) {
    if (error.code === 11000) {
      return genericResponse(
        res,
        normalizeEmail(req.body.email),
        generateSecureToken()
      );
    }

    console.error(
      "Password recovery request failed"
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to process recovery request",
    });
  }
};

// ==========================================
// 2. RESEND RESET OTP
// ==========================================

export const resendResetOTP = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { challenge } = req.body;

    if (
      !validEmail(email) ||
      !validToken(challenge)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid recovery session",
      });
    }

    const rateLimitResult = await checkOTPLimit(
      email,
      PURPOSE
    );

    if (!rateLimitResult.allowed) {
      res.set(
        "Retry-After",
        String(rateLimitResult.retryAfter)
      );

      return res.status(429).json({
        success: false,
        message:
          "Too many recovery requests. Please try again later.",
        retryAfter: rateLimitResult.retryAfter,
      });
    }

    const otp = generateOTP();

    const newOTPHash = hashOTP(
      otp,
      email,
      PURPOSE
    );

    const sentAt = new Date();

    const otpRecord = await OTP.findOneAndUpdate(
      {
        email,
        purpose: PURPOSE,

        challengeHash: hashToken(challenge),

        verified: false,

        expiresAt: { $gt: sentAt },

        attempts: { $lt: MAX_ATTEMPTS },

        sendCount: { $lt: MAX_SENDS },

        lastSentAt: {
          $lte: new Date(
            sentAt.getTime() - RESEND_COOLDOWN
          ),
        },
      },
      {
        $set: {
          otpHash: newOTPHash,

          expiresAt: new Date(
            sentAt.getTime() + OTP_EXPIRY
          ),

          lastSentAt: sentAt,
        },

        $inc: {
          sendCount: 1,
        },
      },
      {
        new: false,
      }
    ).select("+otpHash");

    if (otpRecord) {
      try {
        await sendResetEmail(email, otp);

      } catch {
        // Restore the previous OTP if possible
        await OTP.updateOne(
          {
            _id: otpRecord._id,
            otpHash: newOTPHash,
            verified: false,
          },
          {
            $set: {
              otpHash: otpRecord.otpHash,
              expiresAt: otpRecord.expiresAt,
              lastSentAt: otpRecord.lastSentAt,
            },

            $inc: {
              sendCount: -1,
            },
          }
        );

        console.error(
          "Password reset OTP resend failed"
        );
      }
    }

    return genericResponse(
      res,
      email,
      challenge
    );

  } catch {
    console.error(
      "Password recovery resend request failed"
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to process recovery request",
    });
  }
};

// ==========================================
// 3. VERIFY PASSWORD RESET OTP
// ==========================================

export const verifyResetOTP = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);

    const { otp, challenge } = req.body;

    if (
      !validEmail(email) ||
      !validToken(challenge) ||
      typeof otp !== "string" ||
      !/^\d{6}$/.test(otp)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid verification details",
      });
    }

    const submittedHash = hashOTP(
      otp,
      email,
      PURPOSE
    );

    const resetToken = generateSecureToken();

    const resetTokenExpiresAt = new Date(
      Date.now() + RESET_TOKEN_EXPIRY
    );

    const baseFilter = {
      email,
      purpose: PURPOSE,

      challengeHash: hashToken(challenge),

      verified: false,

      expiresAt: { $gt: new Date() },

      attempts: { $lt: MAX_ATTEMPTS },
    };

    const otpRecord = await OTP.findOneAndUpdate(
      {
        ...baseFilter,
        otpHash: submittedHash,
      },
      {
        $set: {
          verified: true,

          resetTokenHash:
            hashToken(resetToken),

          resetTokenExpiresAt,

          expiresAt: resetTokenExpiresAt,

          resetTokenUsed: false,
        },
      },
      {
        new: true,
      }
    );

    if (!otpRecord) {
      await OTP.findOneAndUpdate(
        {
          ...baseFilter,
          otpHash: { $ne: submittedHash },
        },
        {
          $inc: {
            attempts: 1,
          },
        }
      );

      return res.status(400).json({
        success: false,
        message:
          "Invalid or expired OTP, or maximum attempts reached",
      });
    }

    return res.json({
      success: true,
      message: "OTP verified successfully",
      resetToken,
      expiresIn: 600,
    });

  } catch {
    console.error(
      "Password reset OTP verification failed"
    );

    return res.status(500).json({
      success: false,
      message: "Unable to verify OTP",
    });
  }
};

// ==========================================
// 4. RESET PASSWORD
// ==========================================

export const resetPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);

    const {
      resetToken,
      password,
      confirmPassword,
    } = req.body;

    if (
      !validEmail(email) ||
      !validToken(resetToken)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid password reset request",
      });
    }

    const passwordError =
      validatePassword(password);

    if (passwordError) {
      return res.status(400).json({
        success: false,
        message: passwordError,
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    const resetFilter = {
      email,
      purpose: PURPOSE,

      verified: true,

      resetTokenHash: hashToken(resetToken),

      resetTokenUsed: false,

      resetTokenExpiresAt: {
        $gt: new Date(),
      },

      expiresAt: {
        $gt: new Date(),
      },
    };

    const eligible = await OTP.exists(
      resetFilter
    );

    if (!eligible) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid or expired password reset token",
      });
    }

    const passwordHash = await bcrypt.hash(
      password,
      10
    );

    // Atomically consume the reset token
    const otpRecord = await OTP.findOneAndUpdate(
      {
        ...resetFilter,

        resetTokenExpiresAt: {
          $gt: new Date(),
        },

        expiresAt: {
          $gt: new Date(),
        },
      },
      {
        $set: {
          resetTokenUsed: true,
        },
      },
      {
        new: true,
      }
    );

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid or expired password reset token",
      });
    }

    const expectedVersion =
      otpRecord.resetUserVersion ?? 0;

    const versionFilter =
      expectedVersion === 0
        ? {
            $or: [
              { tokenVersion: 0 },
              {
                tokenVersion: {
                  $exists: false,
                },
              },
            ],
          }
        : {
            tokenVersion: expectedVersion,
          };

    const user = await User.findOneAndUpdate(
      {
        _id: otpRecord.resetUserId,
        email,
        ...versionFilter,
      },
      {
        $set: {
          password: passwordHash,
          isEmailVerified: true,
        },

        $inc: {
          tokenVersion: 1,
        },
      },
      {
        new: true,
      }
    );

    await OTP.deleteOne({
      _id: otpRecord._id,
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message:
          "Recovery session is no longer valid. Please start again.",
      });
    }

    return res.json({
      success: true,
      message:
        "Password reset successfully. Please log in with your new password.",
    });

  } catch {
    console.error(
      "Password reset failed"
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to reset password. Try logging in or restart password recovery.",
    });
  }
};
