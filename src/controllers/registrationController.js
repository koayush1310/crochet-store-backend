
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

const PURPOSE = "registration";

const OTP_EXPIRY = 5 * 60 * 1000;
const RESEND_COOLDOWN = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS = 5;

const normalizeEmail = (email) =>
  typeof email === "string"
    ? email.trim().toLowerCase()
    : "";

const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
  email.length <= 254;

const hashChallenge = (challenge) =>
  crypto
    .createHash("sha256")
    .update(challenge)
    .digest("hex");

const validChallenge = (challenge) =>
  typeof challenge === "string" &&
  /^[a-f0-9]{64}$/.test(challenge);

const sendRegistrationEmail = async (email, otp) => {
  await sendEmail({
    to: email,
    subject: "Custome & Co - Verify Your Email",
    htmlContent: otpEmailTemplate(
      otp,
      PURPOSE
    ),
  });
};

// Register and Send OTP
export const registerUser = async (req, res) => {
  try {
    const { name, password, phone } = req.body;
    const email = normalizeEmail(req.body.email);

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 100 ||
      !validEmail(email) ||
      (phone !== undefined &&
        (typeof phone !== "string" ||
          phone.length > 30))
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter valid registration details",
      });
    }

    const passwordError = validatePassword(password);

    if (passwordError) {
      return res.status(400).json({
        success: false,
        message: passwordError,
      });
    }

    const userExists = await User.exists({ email });

    if (userExists) {
      return res.status(400).json({
        success: false,
        message: "User already exists",
      });
    }

    const existingOTP = await OTP.findOne({
      email,
      purpose: PURPOSE,
    });

    if (
      existingOTP &&
      existingOTP.expiresAt.getTime() > Date.now()
    ) {
      return res.status(429).json({
        success: false,
        message:
          "A registration request is already active. Complete verification or wait for it to expire.",
      });
    }

    // Remove expired registration request
    await OTP.deleteOne({
      email,
      purpose: PURPOSE,
      expiresAt: { $lte: new Date() },
    });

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
          "Too many OTP requests. Please try again later.",
        retryAfter: rateLimitResult.retryAfter,
      });
    }

    const passwordHash = await bcrypt.hash(
      password,
      10
    );

    const otp = generateOTP();

    const challenge = crypto
      .randomBytes(32)
      .toString("hex");

    const otpRecord = await OTP.create({
      email,

      purpose: PURPOSE,

      otpHash: hashOTP(
        otp,
        email,
        PURPOSE
      ),

      challengeHash: hashChallenge(challenge),

      attempts: 0,
      sendCount: 1,

      expiresAt: new Date(
        Date.now() + OTP_EXPIRY
      ),

      lastSentAt: new Date(),

      verified: false,

      registrationData: {
        name: name.trim(),
        phone: phone?.trim() || "",
        passwordHash,
      },
    });

    try {
      await sendRegistrationEmail(email, otp);

    } catch (error) {
      await OTP.deleteOne({
        _id: otpRecord._id,
        verified: false,
      });

      throw error;
    }

    return res.status(200).json({
      success: true,
      message: "Verification code sent to your email",
      email,
      challenge,
      expiresIn: 300,
      resendAfter: 60,
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A registration request already exists",
      });
    }

    console.error("Registration request failed");

    return res.status(500).json({
      success: false,
      message: "Unable to send verification code",
    });
  }
};

// Verify Email and Create Account
export const verifyEmail = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { otp, challenge } = req.body;

    if (
      !validEmail(email) ||
      !validChallenge(challenge) ||
      typeof otp !== "string" ||
      !/^\d{6}$/.test(otp)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid verification details",
      });
    }

    const baseFilter = {
      email,
      purpose: PURPOSE,
      challengeHash: hashChallenge(challenge),
      verified: false,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: MAX_ATTEMPTS },
    };

    const submittedHash = hashOTP(
      otp,
      email,
      PURPOSE
    );

    // Atomically claim a valid OTP
    const otpRecord = await OTP.findOneAndUpdate(
      {
        ...baseFilter,
        otpHash: submittedHash,
      },
      {
        $set: { verified: true },
      },
      {
        new: true,
      }
    ).select("+registrationData.passwordHash");

    if (!otpRecord) {
      // Count incorrect attempts atomically
      await OTP.findOneAndUpdate(
        {
          ...baseFilter,
          otpHash: { $ne: submittedHash },
        },
        {
          $inc: { attempts: 1 },
        }
      );

      return res.status(400).json({
        success: false,
        message:
          "Invalid or expired OTP, or maximum attempts reached",
      });
    }

    const existingUser = await User.exists({
      email,
    });

    if (existingUser) {
      await OTP.deleteOne({
        _id: otpRecord._id,
      });

      return res.status(400).json({
        success: false,
        message: "User already exists",
      });
    }

    await User.create({
      name: otpRecord.registrationData.name,
      email,
      phone: otpRecord.registrationData.phone,

      password:
        otpRecord.registrationData.passwordHash,

      role: "user",

      isEmailVerified: true,
    });

    await OTP.deleteOne({
      _id: otpRecord._id,
    });

    return res.status(201).json({
      success: true,
      message:
        "Email verified successfully. You can now log in.",
    });

  } catch (error) {
    console.error("Email verification failed");

    return res.status(500).json({
      success: false,
      message:
        "Unable to complete verification. Try logging in or restart registration after the code expires.",
    });
  }
};

// Resend Registration OTP
export const resendOTP = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { challenge } = req.body;

    if (
      !validEmail(email) ||
      !validChallenge(challenge)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration session",
      });
    }

    const eligibilityFilter = {
      email,
      purpose: PURPOSE,

      challengeHash: hashChallenge(challenge),

      verified: false,

      expiresAt: { $gt: new Date() },

      attempts: { $lt: MAX_ATTEMPTS },

      sendCount: { $lt: MAX_SENDS },

      lastSentAt: {
        $lte: new Date(
          Date.now() - RESEND_COOLDOWN
        ),
      },
    };

    // Check eligibility before consuming quota
    const eligible =
      await OTP.exists(eligibilityFilter);

    if (!eligible) {
      return res.status(429).json({
        success: false,
        message:
          "Unable to resend OTP. Wait 60 seconds or restart registration if your session has expired.",
      });
    }

    // Persistent email-based OTP limit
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
          "Too many OTP requests. Please try again later.",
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

    // Atomically replace the previous OTP
    const otpRecord = await OTP.findOneAndUpdate(
      eligibilityFilter,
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

    if (!otpRecord) {
      return res.status(429).json({
        success: false,
        message:
          "Another request was processed. Please wait before trying again.",
      });
    }

    try {
      await sendRegistrationEmail(email, otp);

    } catch (error) {
      // Restore the previous OTP if delivery fails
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

      throw error;
    }

    return res.json({
      success: true,
      message: "New verification code sent",
      expiresIn: 300,
      resendAfter: 60,
    });

  } catch (error) {
    console.error("OTP resend failed");

    return res.status(500).json({
      success: false,
      message: "Unable to resend verification code",
    });
  }
};

