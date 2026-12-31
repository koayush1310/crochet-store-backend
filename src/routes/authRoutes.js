
import express from "express";
import rateLimit from "express-rate-limit";

import {
  loginUser,
  getProfile,
  updateProfile,
  addAddress,
  deleteAddress,
} from "../controllers/authController.js";

import {
  registerUser,
  verifyEmail,
  resendOTP,
} from "../controllers/registrationController.js";

import {
  forgotPassword,
  resendResetOTP,
  verifyResetOTP,
  resetPassword,
} from "../controllers/passwordResetController.js";

import {
  googleLogin,
  linkGoogleAccount,
  createGoogleLoginNonce,
  createGoogleLinkNonce,
} from "../controllers/googleAuthController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

const googleNonceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many Google authentication requests. Please try again later.",
  },
});

// Registration OTP sending limit

const otpSendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many verification requests. Please try again later.",
  },
});

// Registration OTP verification limit

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many verification attempts. Please try again later.",
  },
});

// Password recovery OTP sending limit

const recoverySendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many recovery requests. Please try again later.",
  },
});

// Password recovery verification limit

const recoveryVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many verification attempts. Please try again later.",
  },
});

// Password reset limit

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many password reset attempts. Please try again later.",
  },
});

// Google authentication limit

const googleAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many Google authentication attempts. Please try again later.",
  },
});

// Google account linking limit

const googleLinkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many account linking attempts. Please try again later.",
  },
});

// ==========================================
// REGISTRATION
// ==========================================

router.post(
  "/register",
  otpSendLimiter,
  registerUser
);

router.post(
  "/verify-email",
  otpVerifyLimiter,
  verifyEmail
);

router.post(
  "/resend-otp",
  otpSendLimiter,
  resendOTP
);

// ==========================================
// PASSWORD RECOVERY
// ==========================================

router.post(
  "/forgot-password",
  recoverySendLimiter,
  forgotPassword
);

router.post(
  "/resend-reset-otp",
  recoverySendLimiter,
  resendResetOTP
);

router.post(
  "/verify-reset-otp",
  recoveryVerifyLimiter,
  verifyResetOTP
);

router.post(
  "/reset-password",
  passwordResetLimiter,
  resetPassword
);

// ==========================================
// LOGIN
// ==========================================

router.post(
  "/login",
  loginUser
);


// ==========================================
// GOOGLE AUTHENTICATION
// ==========================================

router.post(
  "/google/nonce",
  googleNonceLimiter,
  createGoogleLoginNonce
);

router.post(
  "/google/link/nonce",
  googleNonceLimiter,
  authMiddleware,
  createGoogleLinkNonce
);

router.post(
  "/google",
  googleAuthLimiter,
  googleLogin
);

router.post(
  "/google/link",
  googleLinkLimiter,
  authMiddleware,
  linkGoogleAccount
);


// ==========================================
// PROFILE
// ==========================================

router.get(
  "/profile",
  authMiddleware,
  getProfile
);

router.put(
  "/profile",
  authMiddleware,
  updateProfile
);

// ==========================================
// ADDRESSES
// ==========================================

router.post(
  "/address",
  authMiddleware,
  addAddress
);

router.delete(
  "/address/:index",
  authMiddleware,
  deleteAddress
);

export default router;
