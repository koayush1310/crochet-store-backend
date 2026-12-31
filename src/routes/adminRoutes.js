import express from "express";

import {
  getDashboardStats,
  getRecentOrders,
  getMonthlyRevenue,
  getTopProducts,
} from "../controllers/adminController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");

  next();
});

router.get(
  "/dashboard",
  authMiddleware,
  adminMiddleware,
  getDashboardStats
);

router.get(
  "/recent-orders",
  authMiddleware,
  adminMiddleware,
  getRecentOrders
);

router.get(
  "/monthly-revenue",
  authMiddleware,
  adminMiddleware,
  getMonthlyRevenue
);

router.get(
  "/top-products",
  authMiddleware,
  adminMiddleware,
  getTopProducts
);

export default router;