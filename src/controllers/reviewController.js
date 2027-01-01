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

import {
  normalizeReviewImage,
  createReviewImageId,
  uploadReviewImage,
  cleanupReviewImages,
} from "../utils/reviewImageUpload.js";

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

export const createReview = async (req, res) => {
  const reviewId = new mongoose.Types.ObjectId();

  const attemptedImageIds = [];

  const uploadedImages = [];

  try {
    const multipart = Boolean(
      req.is("multipart/form-data")
    );

    const body = multipart
      ? { ...req.body }
      : req.body;

    validateBody(body);

    const allowedFields = new Set([
      "productId",
      "rating",
      "comment",
    ]);

    if (
      Object.keys(body).some(
        (field) => !allowedFields.has(field)
      )
    ) {
      throw new CatalogError(
        "Invalid review fields"
      );
    }

    const { productId } = body;

    if (!isValidId(productId)) {
      throw new CatalogError(
        "Invalid product ID"
      );
    }

    // Multipart form fields arrive as strings

    let rating = body.rating;

    if (
      multipart &&
      typeof rating === "string" &&
      /^[1-5]$/.test(rating)
    ) {
      rating = Number(rating);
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
      body.comment,
      "Review comment",
      1000
    );

    const files = req.files || [];

    if (
      !Array.isArray(files) ||
      files.length > 3
    ) {
      throw new CatalogError(
        "A maximum of 3 review images is allowed"
      );
    }

    // Validate product before uploading images

    const product = await Product.findById(
      productId
    ).select("_id");

    if (!product) {
      throw new CatalogError(
        "Product not found",
        404
      );
    }

    // Prevent unnecessary uploads for duplicate reviews

    const existingReview = await Review.exists({
      product: product._id,
      user: req.user.id,
    });

    if (existingReview) {
      throw new CatalogError(
        "You already reviewed this product"
      );
    }

    // Normalize all images before uploading

    const processedImages = [];

    for (const file of files) {
      processedImages.push(
        await normalizeReviewImage(file)
      );
    }

    // Upload images outside the MongoDB transaction
    // to avoid duplicate external uploads on transaction retries

    for (const buffer of processedImages) {
      const publicId = createReviewImageId();

      attemptedImageIds.push(publicId);

      const image = await uploadReviewImage(
        buffer,
        publicId
      );

      uploadedImages.push(image);
    }

    // Save review and update rating atomically

    const review =
      await mongoose.connection.transaction(
        async (session) => {
          const currentProduct =
            await Product.findById(productId)
              .select("_id")
              .session(session);

          if (!currentProduct) {
            throw new CatalogError(
              "Product not found",
              404
            );
          }

          const duplicateReview =
            await Review.exists({
              product: currentProduct._id,

              user: req.user.id,
            }).session(session);

          if (duplicateReview) {
            throw new CatalogError(
              "You already reviewed this product"
            );
          }

          const [newReview] = await Review.create(
            [
              {
                _id: reviewId,

                product: currentProduct._id,

                user: req.user.id,

                rating,

                comment,

                images: uploadedImages,
              },
            ],

            {
              session,
            }
          );

          await refreshProductRating(
            currentProduct._id,
            session
          );

          return newReview;
        }
      );

    // Do not return internal image-management identifiers

    const reviewData = review.toObject();

    reviewData.images = uploadedImages.map(
      (image) => ({
        url: image.url,
      })
    );

    return res.status(201).json({
      success: true,
      review: reviewData,
    });

  } catch (error) {
    // Clean up uploads only if the review was not saved

    if (attemptedImageIds.length > 0) {
      try {
        const uncertainCommit =
          error.hasErrorLabel?.(
            "UnknownTransactionCommitResult"
          );

        const savedReview = await Review.exists({
          _id: reviewId,
        }).read("primary");

        if (savedReview) {
          return res.status(201).json({
            success: true,

            message: "Review added successfully",
          });
        }

        if (!uncertainCommit) {
          await cleanupReviewImages(
            attemptedImageIds
          );
        } else {
          console.error(
            "Review transaction outcome requires reconciliation",
            reviewId.toString()
          );
        }

      } catch {
        console.error(
          "Unable to verify review upload cleanup",
          reviewId.toString()
        );
      }
    }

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

export const getReviews = async (req, res) => {
  try {
    const { productId } = req.params;

    if (!isValidId(productId)) {
      throw new CatalogError(
        "Invalid product ID"
      );
    }

    const productExists = await Product.exists({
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

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 1000
    ) {
      throw new CatalogError(
        "Invalid page number"
      );
    }

    const limit = 100;

    const reviews = await Review.find({
      product: productId,
    })
      .select(
        "user rating comment createdAt images.url"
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
      .limit(limit + 1)
      .maxTimeMS(5000);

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

export const deleteReview = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      throw new CatalogError(
        "Invalid review ID"
      );
    }

    const deletedReview =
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

          return review;
        }
      );

    // Delete Cloudinary images only after the
    // database transaction has completed

    const publicIds = (
      deletedReview.images || []
    ).map(
      (image) => image.public_id
    );

    await cleanupReviewImages(publicIds);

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