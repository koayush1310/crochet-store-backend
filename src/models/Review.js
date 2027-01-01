import mongoose from "mongoose";

const reviewImageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      maxlength: 2048,
    },

    public_id: {
      type: String,
      required: true,
      maxlength: 255,
    },
  },
  {
    _id: false,
  }
);

const reviewSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    rating: {
      type: Number,
      required: true,

      min: 1,
      max: 5,

      validate: {
        validator: Number.isInteger,

        message: "Rating must be a whole number",
      },
    },

    comment: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    images: {
      type: [reviewImageSchema],

      default: [],

      validate: {
        validator: (images) =>
          images.length <= 3,

        message:
          "A review cannot contain more than 3 images",
      },
    },
  },
  {
    timestamps: true,
  }
);

// One review per user per product

reviewSchema.index(
  {
    product: 1,
    user: 1,
  },
  {
    unique: true,
  }
);

// Improve product review queries

reviewSchema.index({
  product: 1,
  createdAt: -1,
  _id: -1,
});

export default mongoose.model(
  "Review",
  reviewSchema
);