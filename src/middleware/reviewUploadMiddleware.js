import multer from "multer";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const reviewUpload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,

    files: 3,

    fields: 3,

    fieldSize: 4096,

    fieldNameSize: 50,

    parts: 7,
  },

  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      const error = new Error(
        "Only JPEG, PNG and WebP images are allowed"
      );

      error.code = "INVALID_FILE_TYPE";

      return callback(error);
    }

    callback(null, true);
  },
}).array("images", 3);

const reviewUploadMiddleware = (
  req,
  res,
  next
) => {
  // Preserve existing JSON review submissions

  if (req.is("application/json")) {
    req.files = [];

    return next();
  }

  if (!req.is("multipart/form-data")) {
    return res.status(415).json({
      success: false,

      message: "Unsupported review request format",
    });
  }

  reviewUpload(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,

        message: "Each image must be 5 MB or smaller",
      });
    }

    if (error.code === "INVALID_FILE_TYPE") {
      return res.status(415).json({
        success: false,

        message: "Only JPEG, PNG and WebP images are allowed",
      });
    }

    return res.status(400).json({
      success: false,

      message:
        "Invalid review upload. A maximum of 3 images is allowed.",
    });
  });
};

export default reviewUploadMiddleware;