export class CatalogError extends Error {
  constructor(message, status = 400) {
    super(message);

    this.status = status;
  }
}

export const isValidId = (id) =>
  typeof id === "string" &&
  /^[a-f0-9]{24}$/i.test(id);

export const validateBody = (body) => {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    throw new CatalogError(
      "Invalid request body"
    );
  }
};

export const validateText = (
  value,
  field,
  maxLength
) => {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new CatalogError(
      `${field} must contain between 1 and ${maxLength} characters`
    );
  }

  return value.trim();
};

export const validatePrice = (
  value,
  field = "Price"
) => {
  // Accept numeric strings because
  // HTML form inputs return strings

  if (
    typeof value === "string" &&
    /^\d+(\.\d{1,2})?$/.test(value.trim())
  ) {
    value = Number(value);
  }

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1000000
  ) {
    throw new CatalogError(
      `${field} must be between 0 and 1000000`
    );
  }

  const paise = Math.round(value * 100);

  if (
    Math.abs(value - paise / 100) > 0.000000001
  ) {
    throw new CatalogError(
      `${field} cannot contain more than two decimal places`
    );
  }

  return paise / 100;
};

export const validateImageUrl = (value) => {
  if (
    typeof value !== "string" ||
    value.length > 2048
  ) {
    throw new CatalogError(
      "Invalid image URL"
    );
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    throw new CatalogError(
      "Invalid image URL"
    );
  }

  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME;

  if (!cloudName) {
    throw new Error(
      "Cloudinary configuration is missing"
    );
  }

  if (
    url.protocol !== "https:" ||
    url.hostname !== "res.cloudinary.com" ||
    url.username ||
    url.password ||
    url.port ||
    !url.pathname.startsWith(
      `/${cloudName}/image/upload/`
    )
  ) {
    throw new CatalogError(
      "Only images from the configured Cloudinary account are allowed"
    );
  }

  return url.href;
};

export const validateImages = (images) => {
  if (
    !Array.isArray(images) ||
    images.length > 10
  ) {
    throw new CatalogError(
      "A product can contain a maximum of 10 images"
    );
  }

  return images.map((image) => {
    if (
      !image ||
      typeof image !== "object" ||
      Array.isArray(image)
    ) {
      throw new CatalogError(
        "Invalid product image"
      );
    }

    const result = {
      url: validateImageUrl(image.url),
    };

    if (image.public_id !== undefined) {
      result.public_id = validateText(
        image.public_id,
        "Image public ID",
        255
      );
    }

    return result;
  });
};

export const escapeRegex = (value) =>
  value.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );

export const handleCatalogError = (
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

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message:
        "A record with this name or slug already exists",
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Invalid catalogue details",
    });
  }

  if (error.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message:
        "This product was modified by another request. Please reload and try again.",
    });
  }

  console.error(fallbackMessage);

  return res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
};