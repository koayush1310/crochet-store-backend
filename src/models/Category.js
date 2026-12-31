import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 100,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
    },

    image: {
      type: String,
      default: "",
      maxlength: 2048,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model(
  "Category",
  categorySchema
);