import Product from "../models/Product.js";
import Category from "../models/Category.js";
import slugify from "slugify";

export const createProduct = async (
  req,
  res
) => {
  try {
    const {
      name,
      description,
      price,
      discountPrice,
      category,
      featured,
      images,
    } = req.body;

    const product = await Product.create({
      name,
      slug: slugify(name, {
        lower: true,
      }),
      description,
      price,
      discountPrice,
      category,
      stock,
      featured,
      images,
    });

    res.status(201).json({
      success: true,
      product,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getProducts = async (
  req,
  res
) => {
  try {
    const page =
      Number(req.query.page) || 1;

    const limit = 10;

    const skip =
      (page - 1) * limit;

    const query = {};

    if (req.query.category) {
      query.category =
        req.query.category;
    }

    if (req.query.keyword) {
      query.name = {
        $regex: req.query.keyword,
        $options: "i",
      };
    }

    let sortOption = {
      createdAt: -1,
    };

    if (
      req.query.sort ===
      "price-low"
    ) {
      sortOption = {
        price: 1,
      };
    }

    if (
      req.query.sort ===
      "price-high"
    ) {
      sortOption = {
        price: -1,
      };
    }

    const products =
      await Product.find(query)
        .populate("category")
        .sort(sortOption)
        .skip(skip)
        .limit(limit);

    const total =
      await Product.countDocuments(
        query
      );

    res.json({
      success: true,
      page,
      totalPages: Math.ceil(
        total / limit
      ),
      products,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getProductById =
  async (req, res) => {
    try {
      const product =
        await Product.findById(
          req.params.id
        ).populate("category");

      if (!product) {
        return res.status(404).json({
          success: false,
          message:
            "Product not found",
        });
      }

      res.json({
        success: true,
        product,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
};

export const getFeaturedProducts =
  async (req, res) => {
    try {
      const products =
        await Product.find({
          featured: true,
        })
          .populate("category")
          .limit(8);

      res.json({
        success: true,
        products,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

export const getRelatedProducts =
  async (req, res) => {
    try {
      const product =
        await Product.findById(
          req.params.id
        );

      if (!product) {
        return res.status(404).json({
          success: false,
          message:
            "Product not found",
        });
      }

      const products =
        await Product.find({
          category:
            product.category,
          _id: {
            $ne: product._id,
          },
        })
          .populate("category")
          .limit(4);

      res.json({
        success: true,
        products,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

export const updateProduct =
  async (req, res) => {
    try {
      const updatedProduct =
        await Product.findByIdAndUpdate(
          req.params.id,
          req.body,
          {
            new: true,
          }
        );

      res.json({
        success: true,
        product:
          updatedProduct,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
};

export const deleteProduct =
  async (req, res) => {
    try {
      await Product.findByIdAndDelete(
        req.params.id
      );

      res.json({
        success: true,
        message:
          "Product deleted successfully",
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };