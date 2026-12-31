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

export const getProducts =
  async (req, res) => {
    try {
      const rawPage = req.query.page;

      if (
        rawPage !== undefined &&
        (
          typeof rawPage !== "string" ||
          !/^\d+$/.test(rawPage)
        )
      ) {
        throw new CatalogError(
          "Invalid page number"
        );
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

      const skip =
        (page - 1) * limit;

      const query = {};

      // Category filter

      if (
        req.query.category !== undefined &&
        req.query.category !== ""
      ) {
        if (!isValidId(req.query.category)) {
          throw new CatalogError(
            "Invalid category ID"
          );
        }

        query.category =
          req.query.category;
      }

      // Secure keyword search

      if (
        req.query.keyword !== undefined &&
        req.query.keyword !== ""
      ) {
        if (
          typeof req.query.keyword !== "string" ||
          req.query.keyword.length > 80
        ) {
          throw new CatalogError(
            "Invalid search keyword"
          );
        }

        const keyword =
          req.query.keyword.trim();

        if (keyword) {
          query.name = {
            $regex: escapeRegex(keyword),
            $options: "i",
          };
        }
      }

      // Sorting

      const sort = req.query.sort ?? "";

      let sortOption = {
        createdAt: -1,
        _id: -1,
      };

      if (sort === "price-low") {
        sortOption = {
          price: 1,
          _id: 1,
        };

      } else if (sort === "price-high") {
        sortOption = {
          price: -1,
          _id: -1,
        };

      } else if (sort !== "") {
        throw new CatalogError(
          "Invalid sort option"
        );
      }

      const [products, total] =
        await Promise.all([
          Product.find(query)
            .populate("category")
            .sort(sortOption)
            .skip(skip)
            .limit(limit)
            .maxTimeMS(5000),

          Product.countDocuments(query)
            .maxTimeMS(5000),
        ]);

      return res.json({
        success: true,

        page,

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