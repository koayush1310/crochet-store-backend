import {
  CatalogError,
} from "./catalogValidation.js";

const handleApiError = (
  res,
  error,
  fallbackMessage
) => {
  if (error instanceof CatalogError) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Invalid request details",
    });
  }

  console.error(fallbackMessage);

  return res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
};

export default handleApiError;