
import { OAuth2Client } from "google-auth-library";
import bcrypt from "bcryptjs";

import User from "../models/User.js";
import generateToken from "../utils/generateToken.js";

import crypto from "crypto";
import GoogleNonce from "../models/GoogleNonce.js";

import sanitizeUser from "../utils/sanitizeUser.js";

const googleClient = new OAuth2Client();


const NONCE_EXPIRY = 5 * 60 * 1000;

const hashNonce = (nonce) =>
  crypto
    .createHash("sha256")
    .update(nonce)
    .digest("hex");

const createNonce = async (
  res,
  purpose,
  userId = null
) => {
  try {
    const nonce = crypto
      .randomBytes(32)
      .toString("hex");

    const browserChallenge = crypto
      .randomBytes(32)
      .toString("hex");

    await GoogleNonce.create({
      nonceHash: hashNonce(nonce),

      browserChallengeHash:
        hashNonce(browserChallenge),

      purpose,

      userId,

      expiresAt: new Date(
        Date.now() + NONCE_EXPIRY
      ),
    });

    res.set("Cache-Control", "no-store");

    return res.json({
      success: true,

      nonce,

      browserChallenge,

      expiresIn: 300,
    });

  } catch {
    console.error(
      "Google nonce generation failed"
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to initialize Google authentication",
    });
  }
};

export const createGoogleLoginNonce = (
  req,
  res
) => createNonce(res, "login");

export const createGoogleLinkNonce = (
  req,
  res
) => {
  if (req.user.role !== "user") {
    return res.status(403).json({
      success: false,
      message:
        "Google linking is unavailable for this account",
    });
  }

  return createNonce(
    res,
    "link",
    req.user.id
  );
};


// ==========================================
// VERIFY GOOGLE ID TOKEN
// ==========================================


const verifyGoogleCredential = async (
  credential,
  browserChallenge,
  purpose,
  userId = null
) => {
  if (
    typeof credential !== "string" ||
    !credential ||
    credential.length > 10000 ||
    typeof browserChallenge !== "string" ||
    !/^[a-f0-9]{64}$/.test(browserChallenge)
  ) {
    return null;
  }

  const clientId =
    process.env.GOOGLE_CLIENT_ID;

  if (!clientId) {
    throw new Error(
      "Google Client ID is not configured"
    );
  }

  let payload;

  try {
    const ticket =
      await googleClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });

    payload = ticket.getPayload();

  } catch {
    return null;
  }

  if (
    !payload ||
    typeof payload.sub !== "string" ||
    !payload.sub ||
    typeof payload.email !== "string" ||
    payload.email_verified !== true ||
    typeof payload.nonce !== "string" ||
    !/^[a-f0-9]{64}$/.test(payload.nonce)
  ) {
    return null;
  }

  const email = payload.email
    .trim()
    .toLowerCase();

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254
  ) {
    return null;
  }

  // Atomically consume the nonce.
  // Reused or expired nonces are rejected.

  const nonceRecord =
    await GoogleNonce.findOneAndDelete({
      nonceHash: hashNonce(payload.nonce),

      browserChallengeHash:
        hashNonce(browserChallenge),

      purpose,

      userId,

      expiresAt: {
        $gt: new Date(),
      },
    });

  if (!nonceRecord) {
    return null;
  }

  const authoritativeEmail =
    email.endsWith("@gmail.com") ||
    (
      typeof payload.hd === "string" &&
      payload.hd.length > 0
    );

  return {
    googleId: payload.sub,

    email,

    name:
      typeof payload.name === "string" &&
        payload.name.trim()
        ? payload.name.trim().slice(0, 100)
        : email.split("@")[0].slice(0, 100),

    authoritativeEmail,
  };
};

// ==========================================
// CREATE AUTHENTICATION RESPONSE
// ==========================================

const sendAuthResponse = (
  res,
  user,
  status = 200
) => {
  res.set("Cache-Control", "no-store");
  return res.status(status).json({
    success: true,

    token: generateToken(
      user._id,
      user.role,
      user.tokenVersion ?? 0
    ),

    user: sanitizeUser(user),
  });
};

// ==========================================
// GOOGLE LOGIN / REGISTRATION
// ==========================================

export const googleLogin = async (req, res) => {
  try {
    const {
      credential,
      browserChallenge,
    } = req.body ?? {};

    const identity =
      await verifyGoogleCredential(
        credential,
        browserChallenge,
        "login"
      );

    if (!identity) {
      return res.status(401).json({
        success: false,
        message: "Invalid Google credential",
      });
    }

    // 1. Check for an existing Google identity

    const linkedUser = await User.findOne({
      googleId: identity.googleId,
    }).select("+googleId");

    if (linkedUser) {
      if (linkedUser.role !== "user") {
        return res.status(403).json({
          success: false,
          message:
            "Google login is unavailable for this account",
        });
      }

      return sendAuthResponse(
        res,
        linkedUser
      );
    }

    // 2. Check whether the email already exists

    const existingUser = await User.findOne({
      email: identity.email,
    }).select("+googleId");

    if (existingUser) {
      if (
        existingUser.role !== "user" ||
        existingUser.googleId
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Google login is unavailable for this account",
        });
      }

      // Do not automatically link accounts

      return res.status(409).json({
        success: false,

        code: "ACCOUNT_LINK_REQUIRED",

        message:
          "An account already exists with this email. Log in with your password to link your Google account.",
      });
    }

    // 3. Ensure Google is authoritative
    // for the email of a new account

    if (!identity.authoritativeEmail) {
      return res.status(403).json({
        success: false,

        message:
          "Please register using email verification before linking this Google account.",
      });
    }

    // 4. Create a new Google customer

    const user = await User.create({
      name: identity.name,

      email: identity.email,

      googleId: identity.googleId,

      role: "user",

      isEmailVerified: true,

      tokenVersion: 0,
    });

    return sendAuthResponse(
      res,
      user,
      201
    );

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "An account already exists. Please try logging in again.",
      });
    }

    console.error(
      "Google authentication failed"
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to continue with Google",
    });
  }
};

// ==========================================
// LINK GOOGLE TO EXISTING CUSTOMER
// ==========================================

export const linkGoogleAccount = async (req, res) => {
  try {
    const {
      credential,
      browserChallenge,
      password,
    } = req.body ?? {};

    if (
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Your current password is required",
      });
    }

    const identity =
      await verifyGoogleCredential(
        credential,
        browserChallenge,
        "link",
        req.user.id
      );

    if (!identity) {
      return res.status(401).json({
        success: false,
        message: "Invalid Google credential",
      });
    }

    const user = await User.findById(
      req.user.id
    ).select("+googleId");

    if (!user || user.role !== "user") {
      return res.status(403).json({
        success: false,
        message:
          "Google linking is unavailable for this account",
      });
    }

    // Require matching email addresses

    if (user.email !== identity.email) {
      return res.status(400).json({
        success: false,
        message:
          "Your Google email must match your account email",
      });
    }

    // Require current account password

    if (
      !user.password ||
      !(await bcrypt.compare(
        password,
        user.password
      ))
    ) {
      return res.status(401).json({
        success: false,
        message: "Incorrect password",
      });
    }

    // Non-authoritative Google email addresses
    // require existing email verification.

    if (
      !identity.authoritativeEmail &&
      !user.isEmailVerified
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Verify your account email before linking Google",
      });
    }

    // Check whether the account is already linked

    if (user.googleId) {
      if (
        user.googleId === identity.googleId
      ) {
        return sendAuthResponse(res, user);
      }

      return res.status(409).json({
        success: false,
        message:
          "A different Google account is already linked",
      });
    }

    // Prevent linking a Google identity
    // belonging to another account

    const googleExists = await User.exists({
      googleId: identity.googleId,

      _id: {
        $ne: user._id,
      },
    });

    if (googleExists) {
      return res.status(409).json({
        success: false,
        message:
          "This Google account is already linked",
      });
    }

    // Atomically link Google.
    // Ensure the password and role have not
    // changed during the request.

    const updatedUser =
      await User.findOneAndUpdate(
        {
          _id: user._id,

          role: "user",

          email: identity.email,

          password: user.password,

          googleId: {
            $exists: false,
          },

          $expr: {
            $eq: [
              {
                $ifNull: [
                  "$tokenVersion",
                  0,
                ],
              },
              req.user.tokenVersion,
            ],
          },
        },
        {
          $set: {
            googleId: identity.googleId,
            isEmailVerified: true,
          },

          $inc: {
            tokenVersion: 1,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      ).select("+googleId");

    if (!updatedUser) {
      return res.status(409).json({
        success: false,
        message:
          "Your account has changed. Please log in and try again.",
      });
    }

    return sendAuthResponse(
      res,
      updatedUser
    );

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "This Google account is already linked",
      });
    }

    console.error(
      "Google account linking failed"
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to link Google account",
    });
  }
};
