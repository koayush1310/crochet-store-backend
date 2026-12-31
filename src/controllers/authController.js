
import bcrypt from "bcryptjs";

import User from "../models/User.js";
import generateToken from "../utils/generateToken.js";
import sanitizeUser from "../utils/sanitizeUser.js";

// ==========================================
// LOGIN USER
// ==========================================

export const loginUser = async (req, res) => {
  try {
    const { email, password } =
      req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Email and password are required",
      });
    }

    const normalizedEmail =
      email.trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+googleId");

    if (
      !user ||
      !user.password ||
      !(await bcrypt.compare(
        password,
        user.password
      ))
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    return res.json({
      success: true,

      token: generateToken(
        user._id,
        user.role,
        user.tokenVersion ?? 0
      ),

      user: sanitizeUser(user),
    });

  } catch {
    console.error("Login failed");

    return res.status(500).json({
      success: false,
      message: "Unable to log in",
    });
  }
};

// ==========================================
// GET PROFILE
// ==========================================

export const getProfile = async (req, res) => {
  try {
    const user = await User.findById(
      req.user.id
    ).select("+googleId");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.json({
      success: true,
      user: sanitizeUser(user),
    });

  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch profile",
    });
  }
};

// ==========================================
// UPDATE PROFILE
// ==========================================

export const updateProfile = async (req, res) => {
  try {
    const { name, phone } =
      req.body ?? {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100 ||
      (
        phone !== undefined &&
        (
          typeof phone !== "string" ||
          phone.length > 30
        )
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid profile details",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      {
        name: name.trim(),
        phone: phone?.trim() || "",
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("+googleId");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.json({
      success: true,
      user: sanitizeUser(user),
    });

  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to update profile",
    });
  }
};

// ==========================================
// ADD ADDRESS
// ==========================================

export const addAddress = async (req, res) => {
  try {
    const user = await User.findById(
      req.user.id
    ).select("+googleId");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.addresses.push(req.body);

    await user.save();

    return res.json({
      success: true,
      addresses: user.addresses,
    });

  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to add address",
    });
  }
};

// ==========================================
// DELETE ADDRESS
// ==========================================

export const deleteAddress = async (req, res) => {
  try {
    const user = await User.findById(
      req.user.id
    ).select("+googleId");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const index = Number(req.params.index);

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= user.addresses.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid address index",
      });
    }

    user.addresses.splice(index, 1);

    await user.save();

    return res.json({
      success: true,
      addresses: user.addresses,
    });

  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to delete address",
    });
  }
};
