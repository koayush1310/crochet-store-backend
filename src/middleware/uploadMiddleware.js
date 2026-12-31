import multer from "multer";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 10,
    fields: 0,
    parts: 11,
  },

  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      const error = new Error(
        "Only JPG, JPEG, PNG and WEBP images are allowed"
      );

      error.code = "INVALID_FILE_TYPE";

      return callback(error);
    }

    callback(null, true);
  },
});

export default upload;