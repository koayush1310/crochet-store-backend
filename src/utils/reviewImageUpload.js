import sharp from "sharp";

import { randomUUID } from "node:crypto";

import cloudinary from "../config/cloudinary.js";

import {
  CatalogError,
} from "./catalogValidation.js";

const REVIEW_PREFIX = "crochet-store/reviews/";

const MAX_PIXELS = 20_000_000;

// ==========================================
// VERIFY IMAGE SIGNATURE
// ==========================================

const detectImageFormat = (buffer) => {
  if (!Buffer.isBuffer(buffer)) {
    return null;
  }

  // JPEG

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "jpeg";
  }

  // PNG

  const pngSignature = Buffer.from([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
  ]);

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(pngSignature)
  ) {
    return "png";
  }

  // WEBP

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }

  return null;
};

// ==========================================
// VALIDATE AND COMPRESS IMAGE
// ==========================================

export const normalizeReviewImage = async (file) => {
  const format = detectImageFormat(file.buffer);

  const allowedMimeTypes = {
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  };

  if (
    !format ||
    allowedMimeTypes[format] !== file.mimetype
  ) {
    throw new CatalogError(
      "Invalid or unsupported review image",
      415
    );
  }

  try {
    const image = sharp(file.buffer, {
      limitInputPixels: MAX_PIXELS,
      failOn: "warning",
    });

    const metadata = await image.metadata();

    if (
      metadata.format !== format ||
      !metadata.width ||
      !metadata.height ||
      metadata.width * metadata.height > MAX_PIXELS ||
      (metadata.pages || 1) > 1
    ) {
      throw new Error("Invalid image");
    }

    return await image
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality: 85,
      })
      .toBuffer();

  } catch {
    throw new CatalogError(
      "Invalid image, unsupported animation or excessive image dimensions",
      415
    );
  }
};

// ==========================================
// GENERATE SAFE PUBLIC ID
// ==========================================

export const createReviewImageId = () =>
  `${REVIEW_PREFIX}${randomUUID()}`;

// ==========================================
// UPLOAD TO CLOUDINARY
// ==========================================

export const uploadReviewImage = (
  buffer,
  publicId
) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,

        resource_type: "image",

        allowed_formats: ["webp"],

        overwrite: false,
      },

      (error, result) => {
        if (error) {
          return reject(error);
        }

        if (
          !result?.secure_url ||
          result.public_id !== publicId
        ) {
          return reject(
            new Error("Invalid Cloudinary response")
          );
        }

        resolve({
          url: result.secure_url,

          public_id: result.public_id,
        });
      }
    );

    stream.on("error", reject);

    stream.end(buffer);
  });
};

// ==========================================
// DELETE REVIEW IMAGES
// ==========================================

export const cleanupReviewImages = async (
  publicIds = []
) => {
  const validIds = [...new Set(publicIds)].filter(
    (id) =>
      typeof id === "string" &&
      /^crochet-store\/reviews\/[a-f0-9-]{36}$/.test(id)
  );

  const results = await Promise.allSettled(
    validIds.map(async (publicId) => {
      const result =
        await cloudinary.uploader.destroy(
          publicId,
          {
            resource_type: "image",

            invalidate: true,
          }
        );

      if (
        result.result !== "ok" &&
        result.result !== "not found"
      ) {
        throw new Error("Image deletion failed");
      }
    })
  );

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(
        "Review image cleanup failed:",
        validIds[index]
      );
    }
  });
};