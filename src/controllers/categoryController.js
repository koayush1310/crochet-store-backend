import Category from "../models/Category.js";
import slugify from "slugify";

export const createCategory = async (
  req,
  res
) => {
  try {
    const { name, image } = req.body;

    const categoryExists =
      await Category.findOne({ name });

    if (categoryExists) {
      return res.status(400).json({
        success: false,
        message:
          "Category already exists",
      });
    }

    const category =
      await Category.create({
        name,
        slug: slugify(name, {
          lower: true,
        }),
        image,
      });

    res.status(201).json({
      success: true,
      category,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getCategories = async (
  req,
  res
) => {
  try {
    const categories =
      await Category.find().sort({
        createdAt: -1,
      });

    res.json({
      success: true,
      categories,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getCategoryById = async (
  req,
  res
) => {
  try {
    const category =
      await Category.findById(
        req.params.id
      );

    if (!category) {
      return res.status(404).json({
        success: false,
        message:
          "Category not found",
      });
    }

    res.json({
      success: true,
      category,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const updateCategory = async (
  req,
  res
) => {
  try {
    const { name, image } = req.body;

    const category =
      await Category.findByIdAndUpdate(
        req.params.id,
        {
          name,
          slug: slugify(name, {
            lower: true,
          }),
          image,
        },
        {
          new: true,
        }
      );

    res.json({
      success: true,
      category,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const deleteCategory = async (
  req,
  res
) => {
  try {
    await Category.findByIdAndDelete(
      req.params.id
    );

    res.json({
      success: true,
      message:
        "Category deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};