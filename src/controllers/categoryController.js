import Category from "../models/Category.js";

import Product from "../models/Product.js";

import slugify from "slugify";

import {
  CatalogError,
  isValidId,
  validateBody,
  validateText,
  validateImageUrl,
  handleCatalogError,
} from "../utils/catalogValidation.js";

// ==========================================
// VALIDATE CATEGORY DETAILS
// ==========================================

const validateCategoryInput = async (
  body,
  existingCategory = null
) => {
  validateBody(body);

  const data = {};

  const creating = !existingCategory;

  if (
    creating ||
    Object.hasOwn(body, "name")
  ) {
    data.name = validateText(
      body.name,
      "Category name",
      100
    );

    const duplicateQuery = {
      name: data.name,
    };

    if (existingCategory) {
      duplicateQuery._id = {
        $ne: existingCategory._id,
      };
    }

    const categoryExists =
      await Category.findOne(
        duplicateQuery
      ).collation({
        locale: "en",
        strength: 2,
      });

    if (categoryExists) {
      throw new CatalogError(
        "Category already exists",
        409
      );
    }

    if (
      creating ||
      data.name !== existingCategory.name
    ) {
      data.slug = slugify(data.name, {
        lower: true,
        strict: true,
        trim: true,
      });

      if (!data.slug) {
        throw new CatalogError(
          "Unable to generate category slug"
        );
      }
    }
  }

  if (Object.hasOwn(body, "image")) {
    data.image =
      body.image === ""
        ? ""
        : validateImageUrl(body.image);
  }

  if (Object.keys(data).length === 0) {
    throw new CatalogError(
      "No valid category fields provided"
    );
  }

  return data;
};

// ==========================================
// CREATE CATEGORY
// ==========================================

export const createCategory =
  async (req, res) => {
    try {
      const data =
        await validateCategoryInput(
          req.body
        );

      const category =
        await Category.create(data);

      return res.status(201).json({
        success: true,
        category,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to create category"
      );
    }
  };

// ==========================================
// GET ALL CATEGORIES
// ==========================================

export const getCategories =
  async (req, res) => {
    try {
      const categories =
        await Category.find().sort({
          createdAt: -1,
        });

      return res.json({
        success: true,
        categories,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to fetch categories"
      );
    }
  };

// ==========================================
// GET CATEGORY BY ID
// ==========================================

export const getCategoryById =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid category ID"
        );
      }

      const category =
        await Category.findById(
          req.params.id
        );

      if (!category) {
        throw new CatalogError(
          "Category not found",
          404
        );
      }

      return res.json({
        success: true,
        category,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to fetch category"
      );
    }
  };

// ==========================================
// UPDATE CATEGORY
// ==========================================

export const updateCategory =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid category ID"
        );
      }

      const category =
        await Category.findById(
          req.params.id
        );

      if (!category) {
        throw new CatalogError(
          "Category not found",
          404
        );
      }

      const data =
        await validateCategoryInput(
          req.body,
          category
        );

      category.set(data);

      await category.save();

      return res.json({
        success: true,
        category,
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to update category"
      );
    }
  };

// ==========================================
// DELETE CATEGORY
// ==========================================

export const deleteCategory =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid category ID"
        );
      }

      const category =
        await Category.findById(
          req.params.id
        );

      if (!category) {
        throw new CatalogError(
          "Category not found",
          404
        );
      }

      // Prevent orphaned product references

      const productsExist =
        await Product.exists({
          category: category._id,
        });

      if (productsExist) {
        throw new CatalogError(
          "This category contains products. Move or delete its products before deleting the category.",
          409
        );
      }

      await Category.deleteOne({
        _id: category._id,
      });

      return res.json({
        success: true,

        message:
          "Category deleted successfully",
      });

    } catch (error) {
      return handleCatalogError(
        res,
        error,
        "Unable to delete category"
      );
    }
  };