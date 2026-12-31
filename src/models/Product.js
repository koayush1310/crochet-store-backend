import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
      max: 1000000,
      validate: Number.isFinite,
    },

    discountPrice: {
      type: Number,
      default: 0,
      min: 0,
      max: 1000000,

      validate: {
        validator: function (value) {
          return (
            Number.isFinite(value) &&
            value <= this.price
          );
        },

        message:
          "Discount price cannot exceed product price",
      },
    },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },

    images: [
      {
        url: String,
        public_id: String,
      },
    ],

    featured: {
      type: Boolean,
      default: false,
    },

    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    numReviews: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,

    optimisticConcurrency: true,
  }
);

export default mongoose.model(
  "Product",
  productSchema
);