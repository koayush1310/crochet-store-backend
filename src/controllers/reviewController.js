import mongoose from "mongoose";

import Review from "../models/Review.js";
import Product from "../models/Product.js";

import {
  CatalogError,
  isValidId,
  validateBody,
  validateText,
} from "../utils/catalogValidation.js";

import handleApiError from "../utils/handleApiError.js";

// ==========================================
// RECALCULATE PRODUCT RATINGS
// ==========================================

const refreshProductRating = async (
  productId,
  session
) => {
  const result = await Review.aggregate([
    {
      $match: {
        product: productId,
      },
    },

    {
      $group: {
        _id: null,

        averageRating: {
          $avg: "$rating",
        },

        totalReviews: {
          $sum: 1,
        },
      },
    },
  ]).session(session);

  const averageRating =
    result[0]?.averageRating ?? 0;

  const totalReviews =
    result[0]?.totalReviews ?? 0;

  await Product.updateOne(
    {
      _id: productId,
    },

    {
      $set: {
        rating: averageRating,
        numReviews: totalReviews,
      },

      $inc: {
        __v: 1,
      },
    },

    {
      session,
      runValidators: true,
    }
  );
};

// ==========================================
// CREATE REVIEW
// ==========================================

export const createReview =
  async (req, res) => {
    try {
      validateBody(req.body);

      const {
        productId,
        rating,
      } = req.body;

      if (!isValidId(productId)) {
        throw new CatalogError(
          "Invalid product ID"
        );
      }

      if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
      ) {
        throw new CatalogError(
          "Rating must be an integer between 1 and 5"
        );
      }

      const comment = validateText(
        req.body.comment,
        "Review comment",
        1000
      );

      const review =
        await mongoose.connection.transaction(
          async (session) => {
            const product =
              await Product.findById(
                productId
              )
                .select("_id")
                .session(session);

            if (!product) {
              throw new CatalogError(
                "Product not found",
                404
              );
            }

            const existingReview =
              await Review.exists({
                product: product._id,
                user: req.user.id,
              }).session(session);

            if (existingReview) {
              throw new CatalogError(
                "You already reviewed this product"
              );
            }

            const [newReview] =
              await Review.create(
                [
                  {
                    product: product._id,

                    user: req.user.id,

                    rating,

                    comment,
                  },
                ],

                {
                  session,
                }
              );

            await refreshProductRating(
              product._id,
              session
            );

            return newReview;
          }
        );

      return res.status(201).json({
        success: true,
        review,
      });

    } catch (error) {
      if (error.code === 11000) {
        return res.status(400).json({
          success: false,

          message:
            "You already reviewed this product",
        });
      }

      return handleApiError(
        res,
        error,
        "Unable to create review"
      );
    }
  };

// ==========================================
// GET PRODUCT REVIEWS
// ==========================================

export const getReviews =
  async (req, res) => {
    try {
      const { productId } = req.params;

      if (!isValidId(productId)) {
        throw new CatalogError(
          "Invalid product ID"
        );
      }

      const productExists =
        await Product.exists({
          _id: productId,
        });

      if (!productExists) {
        throw new CatalogError(
          "Product not found",
          404
        );
      }

      const rawPage =
        req.query.page ?? "1";

      if (
        typeof rawPage !== "string" ||
        !/^\d+$/.test(rawPage)
      ) {
        throw new CatalogError(
          "Invalid page number"
        );
      }

      const page = Number(rawPage);

      if (page < 1 || page > 1000) {
        throw new CatalogError(
          "Invalid page number"
        );
      }

      const limit = 100;

      const reviews =
        await Review.find({
          product: productId,
        })
          .select(
            "user rating comment createdAt"
          )
          .populate(
            "user",
            "name -_id"
          )
          .sort({
            createdAt: -1,
            _id: -1,
          })
          .skip((page - 1) * limit)
          .limit(limit + 1);

      return res.json({
        success: true,

        reviews: reviews.slice(0, limit),

        page,

        hasMore: reviews.length > limit,
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to fetch reviews"
      );
    }
  };

// ==========================================
// DELETE REVIEW - ADMIN ONLY
// ==========================================

export const deleteReview =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid review ID"
        );
      }

      await mongoose.connection.transaction(
        async (session) => {
          const review =
            await Review.findByIdAndDelete(
              req.params.id
            ).session(session);

          if (!review) {
            throw new CatalogError(
              "Review not found",
              404
            );
          }

          await refreshProductRating(
            review.product,
            session
          );
        }
      );

      return res.json({
        success: true,

        message:
          "Review deleted successfully",
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to delete review"
      );
    }
  };