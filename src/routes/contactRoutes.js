import express from "express";
import rateLimit from "express-rate-limit";

import {
  createContact,
  getContacts,
  updateContactStatus,
  deleteContact,
} from "../controllers/contactController.js";

import authMiddleware from "../middleware/authMiddleware.js";

import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

// Prevent caching of contact information

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");

  next();
});

// Contact form spam protection

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  max: 10,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,

    message:
      "Too many enquiries. Please try again after 15 minutes.",
  },
});

// Public contact form

router.post(
  "/",
  contactLimiter,
  createContact
);

// Admin contact management

router.get(
  "/",
  authMiddleware,
  adminMiddleware,
  getContacts
);

router.put(
  "/:id/status",
  authMiddleware,
  adminMiddleware,
  updateContactStatus
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteContact
);

export default router;