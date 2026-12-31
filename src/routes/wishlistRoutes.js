import express from "express";

import {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
} from "../controllers/wishlistController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");

  next();
});

router.get(
  "/",
  authMiddleware,
  getWishlist
);

router.post(
  "/:productId",
  authMiddleware,
  addToWishlist
);

router.delete(
  "/:productId",
  authMiddleware,
  removeFromWishlist
);

export default router;