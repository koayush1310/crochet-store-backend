import Review from "../models/Review.js";
import Product from "../models/Product.js";

export const createReview = async (
  req,
  res
) => {
  try {
    const {
      productId,
      rating,
      comment,
    } = req.body;

    const existingReview =
      await Review.findOne({
        product: productId,
        user: req.user.id,
      });

    if (existingReview) {
      return res.status(400).json({
        success: false,
        message:
          "You already reviewed this product",
      });
    }

    const review =
      await Review.create({
        product: productId,
        user: req.user.id,
        rating,
        comment,
      });

    const reviews =
      await Review.find({
        product: productId,
      });

    const avgRating =
      reviews.reduce(
        (acc, item) => acc + item.rating,
        0
      ) / reviews.length;

    await Product.findByIdAndUpdate(
      productId,
      {
        rating: avgRating,
        numReviews: reviews.length,
      }
    );

    res.status(201).json({
      success: true,
      review,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getReviews =
  async (req, res) => {
    try {
      const reviews =
        await Review.find({
          product: req.params.productId,
        })
          .populate(
            "user",
            "name"
          )
          .sort({
            createdAt: -1,
          });

      res.json({
        success: true,
        reviews,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

export const deleteReview =
  async (req, res) => {
    try {
      await Review.findByIdAndDelete(
        req.params.id
      );

      res.json({
        success: true,
        message:
          "Review deleted successfully",
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };