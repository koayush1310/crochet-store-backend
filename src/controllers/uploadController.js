import cloudinary from "../config/cloudinary.js";

// ==========================================
// VALIDATE IMAGE CONTENT
// ==========================================

const isValidImage = (file) => {
  const buffer = file.buffer;

  if (!Buffer.isBuffer(buffer)) {
    return false;
  }

  // JPEG / JPG

  if (file.mimetype === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  // PNG

  if (file.mimetype === "image/png") {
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

    return (
      buffer.length >= 8 &&
      buffer
        .subarray(0, 8)
        .equals(pngSignature)
    );
  }

  // WEBP

  if (file.mimetype === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }

  return false;
};

// ==========================================
// UPLOAD SINGLE IMAGE TO CLOUDINARY
// ==========================================

const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "crochet-store",

        resource_type: "image",

        allowed_formats: [
          "jpg",
          "jpeg",
          "png",
          "webp",
        ],

        use_filename: false,

        unique_filename: true,

        overwrite: false,
      },

      (error, result) => {
        if (error) {
          return reject(error);
        }

        if (!result?.secure_url || !result?.public_id) {
          return reject(
            new Error("Invalid Cloudinary response")
          );
        }

        resolve(result);
      }
    );

    stream.on("error", reject);

    stream.end(buffer);
  });
};

// ==========================================
// UPLOAD IMAGES
// ==========================================

export const uploadImages = async (req, res) => {
  const uploadedImages = [];

  try {
    // Check whether images were provided

    if (
      !Array.isArray(req.files) ||
      req.files.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one image",
      });
    }

    // Validate all images before uploading

    for (const file of req.files) {
      if (!isValidImage(file)) {
        return res.status(415).json({
          success: false,
          message: "Invalid or unsupported image file",
        });
      }
    }

    // Upload images sequentially

    for (const file of req.files) {
      const result = await uploadToCloudinary(
        file.buffer
      );

      uploadedImages.push({
        url: result.secure_url,

        public_id: result.public_id,
      });
    }

    return res.status(200).json({
      success: true,
      images: uploadedImages,
    });

  } catch (error) {
    // Clean up successfully uploaded images
    // if a later upload fails

    await Promise.allSettled(
      uploadedImages.map(async (image) => {
        try {
          await cloudinary.uploader.destroy(
            image.public_id,
            {
              resource_type: "image",
            }
          );
        } catch {
          console.error(
            "Failed to clean up an uploaded image"
          );
        }
      })
    );

    console.error("Image upload failed");

    return res.status(500).json({
      success: false,
      message: "Unable to upload images",
    });
  }
};