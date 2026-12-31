import express from "express";
import multer from "multer";

import upload from "../middleware/uploadMiddleware.js";

import { uploadImages } from "../controllers/uploadController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

const handleUpload = (req, res, next) => {
  upload.array("images", 10)(
    req,
    res,
    (error) => {
      if (!error) {
        return next();
      }

      if (error.code === "INVALID_FILE_TYPE") {
        return res.status(415).json({
          success: false,
          message:
            "Only JPG, JPEG, PNG and WEBP images are allowed",
        });
      }

      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({
            success: false,
            message:
              "Each image must be smaller than 5 MB",
          });
        }

        if (
          error.code === "LIMIT_FILE_COUNT" ||
          error.code === "LIMIT_UNEXPECTED_FILE"
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Too many images or invalid upload field",
          });
        }

        return res.status(400).json({
          success: false,
          message: "Invalid upload request",
        });
      }

      console.error("Upload processing failed");

      return res.status(500).json({
        success: false,
        message: "Unable to process images",
      });
    }
  );
};

router.post(
  "/",
  authMiddleware,
  adminMiddleware,
  handleUpload,
  uploadImages
);

export default router;