import express from "express";

import rateLimit from "express-rate-limit";

import {
  createReview,
  getReviews,
  deleteReview,
} from "../controllers/reviewController.js";

import authMiddleware from "../middleware/authMiddleware.js";

import adminMiddleware from "../middleware/adminMiddleware.js";

import reviewUploadMiddleware from "../middleware/reviewUploadMiddleware.js";

const router = express.Router();

// ==========================================
// REVIEW SUBMISSION RATE LIMIT
// ==========================================

const reviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  max: 10,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,

    message:
      "Too many review requests. Please try again later.",
  },
});

// ==========================================
// CREATE REVIEW
// ==========================================

router.post(
  "/",

  authMiddleware,

  reviewLimiter,

  reviewUploadMiddleware,

  createReview
);

// ==========================================
// GET REVIEWS
// ==========================================

router.get(
  "/:productId",

  getReviews
);

// ==========================================
// DELETE REVIEW - ADMIN ONLY
// ==========================================

router.delete(
  "/:id",

  authMiddleware,

  adminMiddleware,

  deleteReview
);

export default router;