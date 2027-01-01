import Product from "../models/Product.js";
import Category from "../models/Category.js";

import slugify from "slugify";

import {
  CatalogError,
  isValidId,
  validateBody,
  validateText,
  validatePrice,
  validateImages,
  escapeRegex,
  handleCatalogError,
} from "../utils/catalogValidation.js";

// ==========================================
// VALIDATE PRODUCT INPUT
// ==========================================

const validateProductInput = async (
  body,
  existingProduct = null
) => {
  validateBody(body);

  const data = {};

  const creating = !existingProduct;

  const has = (field) =>
    Object.hasOwn(body, field);

  // Product name and slug

  if (creating || has("name")) {
    data.name = validateText(
      body.name,
      "Product name",
      120
    );

    if (
      creating ||
      data.name !== existingProduct.name
    ) {
      data.slug = slugify(data.name, {
        lower: true,
        strict: true,
        trim: true,
      });

      if (!data.slug) {
        throw new CatalogError(
          "Unable to generate a valid product slug"
        );
      }
    }
  }

  // Description

  if (creating || has("description")) {
    data.description = validateText(
      body.description,
      "Description",
      4000
    );
  }

  // Price

  if (creating || has("price")) {
    data.price = validatePrice(
      body.price
    );
  }

  // Discount price

  if (has("discountPrice")) {
    data.discountPrice = validatePrice(
      body.discountPrice,
      "Discount price"
    );
  }

  const finalPrice =
    data.price ?? existingProduct?.price;

  const finalDiscountPrice =
    data.discountPrice ??
    existingProduct?.discountPrice ??
    0;

  if (finalDiscountPrice > finalPrice) {
    throw new CatalogError(
      "Discount price cannot exceed product price"
    );
  }

  // Category

  if (creating || has("category")) {
    if (!isValidId(body.category)) {
      throw new CatalogError(
        "Invalid category ID"
      );
    }

    const categoryExists =
      await Category.exists({
        _id: body.category,
      });

    if (!categoryExists) {
      throw new CatalogError(
        "Category does not exist",
        404
      );
    }

    data.category = body.category;
  }

  // Featured status

  if (has("featured")) {
    if (typeof body.featured !== "boolean") {
      throw new CatalogError(
        "Featured must be true or false"
      );
    }

    data.featured = body.featured;
  }

  // Product images

  if (has("images")) {
    data.images = validateImages(
      body.images
    );
  }

  if (Object.keys(data).length === 0) {
    throw new CatalogError(
      "No valid product fields provided"
    );
  }

  return data;
};

// ==========================================
// CREATE PRODUCT
// ==========================================

export const createProduct =
  async (req, res) => {
    try {
      const data =
        await validateProductInput(
          req.body
        );

      const product =
        await Product.create(data);

      return res.status(201).json({
        success: true,
        product,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to create product"
      );
    }
  };

// ==========================================
// GET PRODUCTS
// ==========================================

export const getProducts = async (req, res) => {
  try {
    const {
      page: rawPage,
      category,
      keyword,
      minPrice,
      maxPrice,
      minRating,
      featured,
      sort = "",
    } = req.query;

    // ==========================================
    // PAGINATION VALIDATION
    // ==========================================

    if (
      rawPage !== undefined &&
      (
        typeof rawPage !== "string" ||
        !/^\d+$/.test(rawPage)
      )
    ) {
      throw new CatalogError("Invalid page number");
    }

    const page =
      rawPage === undefined
        ? 1
        : Number(rawPage);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 1000
    ) {
      throw new CatalogError(
        "Page must be between 1 and 1000"
      );
    }

    const limit = 10;
    const skip = (page - 1) * limit;

    const query = {};

    // ==========================================
    // CATEGORY FILTER
    // ==========================================

    if (
      category !== undefined &&
      category !== ""
    ) {
      if (
        typeof category !== "string" ||
        !isValidId(category)
      ) {
        throw new CatalogError(
          "Invalid category ID"
        );
      }

      query.category = category;
    }

    // ==========================================
    // SECURE KEYWORD SEARCH
    // ==========================================

    if (keyword !== undefined && keyword !== "") {
      if (
        typeof keyword !== "string" ||
        keyword.length > 80
      ) {
        throw new CatalogError(
          "Invalid search keyword"
        );
      }

      const searchTerm = keyword.trim();

      if (searchTerm) {
        const safeKeyword = escapeRegex(searchTerm);

        query.$or = [
          {
            name: {
              $regex: safeKeyword,
              $options: "i",
            },
          },
          {
            description: {
              $regex: safeKeyword,
              $options: "i",
            },
          },
        ];
      }
    }

    // ==========================================
    // PRICE FILTER
    // ==========================================

    const parsePrice = (value, label) => {
      if (
        typeof value !== "string" ||
        !/^\d{1,12}(\.\d{1,2})?$/.test(value)
      ) {
        throw new CatalogError(
          `Invalid ${label}`
        );
      }

      const price = Number(value);

      if (
        !Number.isFinite(price) ||
        price < 0
      ) {
        throw new CatalogError(
          `Invalid ${label}`
        );
      }

      return price;
    };

    const minimum =
      minPrice !== undefined && minPrice !== ""
        ? parsePrice(minPrice, "minimum price")
        : undefined;

    const maximum =
      maxPrice !== undefined && maxPrice !== ""
        ? parsePrice(maxPrice, "maximum price")
        : undefined;

    if (
      minimum !== undefined &&
      maximum !== undefined &&
      minimum > maximum
    ) {
      throw new CatalogError(
        "Minimum price cannot exceed maximum price"
      );
    }

    if (
      minimum !== undefined ||
      maximum !== undefined
    ) {
      query.price = {};

      if (minimum !== undefined) {
        query.price.$gte = minimum;
      }

      if (maximum !== undefined) {
        query.price.$lte = maximum;
      }
    }

    // ==========================================
    // RATING FILTER
    // ==========================================

    if (
      minRating !== undefined &&
      minRating !== ""
    ) {
      if (
        typeof minRating !== "string" ||
        !/^[1-5]$/.test(minRating)
      ) {
        throw new CatalogError(
          "Rating must be between 1 and 5"
        );
      }

      query.rating = {
        $gte: Number(minRating),
      };

      // Only include products with actual reviews

      query.numReviews = {
        $gt: 0,
      };
    }

    // ==========================================
    // FEATURED FILTER
    // ==========================================

    if (
      featured !== undefined &&
      featured !== ""
    ) {
      if (
        featured !== "true" &&
        featured !== "false"
      ) {
        throw new CatalogError(
          "Invalid featured filter"
        );
      }

      query.featured = featured === "true";
    }

    // ==========================================
    // SORT OPTIONS
    // ==========================================

    const sortOptions = {
      "": {
        createdAt: -1,
        _id: -1,
      },

      newest: {
        createdAt: -1,
        _id: -1,
      },

      oldest: {
        createdAt: 1,
        _id: 1,
      },

      "price-low": {
        price: 1,
        _id: 1,
      },

      "price-high": {
        price: -1,
        _id: -1,
      },

      "name-az": {
        name: 1,
        _id: 1,
      },

      "name-za": {
        name: -1,
        _id: 1,
      },

      rating: {
        rating: -1,
        numReviews: -1,
        _id: 1,
      },

      reviews: {
        numReviews: -1,
        rating: -1,
        _id: 1,
      },
    };

    if (
      typeof sort !== "string" ||
      !Object.hasOwn(sortOptions, sort)
    ) {
      throw new CatalogError(
        "Invalid sort option"
      );
    }

    // ==========================================
    // DATABASE QUERY
    // ==========================================

    const productQuery = Product.find(query)
      .populate("category")
      .sort(sortOptions[sort])
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000);

    // Case-insensitive alphabetical sorting

    if (
      sort === "name-az" ||
      sort === "name-za"
    ) {
      productQuery.collation({
        locale: "en",
        strength: 2,
      });
    }

    const [products, total] = await Promise.all([
      productQuery,

      Product.countDocuments(query)
        .maxTimeMS(5000),
    ]);

    return res.json({
      success: true,

      page,

      total,

      limit,

      totalPages: Math.ceil(total / limit),

      products,
    });

  } catch (error) {
    return handleCatalogError(
      res,
      error,
      "Unable to fetch products"
    );
  }
};

// ==========================================
// GET PRODUCT BY ID
// ==========================================

export const getProductById =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid product ID"
        );
      }

      const product =
        await Product.findById(
          req.params.id
        ).populate("category");

      if (!product) {
        throw new CatalogError(
          "Product not found",
          404
        );
      }

      return res.json({
        success: true,
        product,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to fetch product"
      );
    }
  };

// ==========================================
// GET FEATURED PRODUCTS
// ==========================================

export const getFeaturedProducts =
  async (req, res) => {
    try {
      const products =
        await Product.find({
          featured: true,
        })
          .populate("category")
          .limit(8);

      return res.json({
        success: true,
        products,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to fetch featured products"
      );
    }
  };

// ==========================================
// GET RELATED PRODUCTS
// ==========================================

export const getRelatedProducts =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid product ID"
        );
      }

      const product =
        await Product.findById(
          req.params.id
        );

      if (!product) {
        throw new CatalogError(
          "Product not found",
          404
        );
      }

      const products =
        await Product.find({
          category: product.category,

          _id: {
            $ne: product._id,
          },
        })
          .populate("category")
          .limit(4);

      return res.json({
        success: true,
        products,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to fetch related products"
      );
    }
  };

// ==========================================
// UPDATE PRODUCT
// ==========================================

export const updateProduct =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid product ID"
        );
      }

      const product =
        await Product.findById(
          req.params.id
        );

      if (!product) {
        throw new CatalogError(
          "Product not found",
          404
        );
      }

      const data =
        await validateProductInput(
          req.body,
          product
        );

      product.set(data);

      await product.save();

      return res.json({
        success: true,
        product,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to update product"
      );
    }
  };

// ==========================================
// DELETE PRODUCT
// ==========================================

export const deleteProduct =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid product ID"
        );
      }

      const product =
        await Product.findByIdAndDelete(
          req.params.id
        );

      if (!product) {
        throw new CatalogError(
          "Product not found",
          404
        );
      }

      return res.json({
        success: true,
        message:
          "Product deleted successfully",
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to delete product"
      );
    }
  };