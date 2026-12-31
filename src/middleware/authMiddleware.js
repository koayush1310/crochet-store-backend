
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";

const authMiddleware = async (
  req,
  res,
  next
) => {
  const authorization =
    req.headers.authorization;

  if (
    typeof authorization !== "string" ||
    !/^Bearer\s+\S+$/i.test(authorization)
  ) {
    return res.status(401).json({
      success: false,
      message: "No valid token provided",
    });
  }

  const token = authorization.split(/\s+/)[1];

  let decoded;

  try {
    decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ["HS256"],
      }
    );

  } catch {
    return res.status(401).json({
      success: false,
      message:
        "Invalid or expired session. Please log in again.",
    });
  }

  if (
    !decoded ||
    typeof decoded !== "object" ||
    !mongoose.isValidObjectId(decoded.id)
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid session",
    });
  }

  try {
    const user = await User.findById(
      decoded.id
    ).select("_id role tokenVersion");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    const currentVersion =
      user.tokenVersion ?? 0;

    const tokenVersion =
      decoded.tokenVersion ?? 0;

    if (currentVersion !== tokenVersion) {
      return res.status(401).json({
        success: false,
        message:
          "Your session has expired. Please log in again.",
      });
    }

    req.user = {
      ...decoded,
      id: user._id.toString(),
      role: user.role,
      tokenVersion: currentVersion,
    };

    return next();

  } catch {
    console.error(
      "Authentication database lookup failed"
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to authenticate request",
    });
  }
};

export default authMiddleware;
