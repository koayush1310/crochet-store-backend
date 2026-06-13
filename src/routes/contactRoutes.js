import express from "express";

import {
  createContact,
  getContacts,
  updateContactStatus,
  deleteContact,
} from "../controllers/contactController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

router.post(
  "/",
  createContact
);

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