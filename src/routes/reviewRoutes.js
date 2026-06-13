import express from "express";

import {
  createReview,
  getReviews,
  deleteReview,
} from "../controllers/reviewController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

router.post(
  "/",
  authMiddleware,
  createReview
);

router.get(
  "/:productId",
  getReviews
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteReview
);

export default router;