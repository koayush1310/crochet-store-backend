import mongoose from "mongoose";

export const MAX_WISHLIST_ITEMS = 200;

const wishlistSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    products: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true,
      },
    ],
  }
);

export default mongoose.model(
  "Wishlist",
  wishlistSchema
);