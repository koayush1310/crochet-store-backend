import mongoose from "mongoose";

export const MAX_ORDER_ITEMS = 20;
export const MAX_ITEM_QUANTITY = 99;

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    image: {
      type: String,
      default: "",
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_ITEM_QUANTITY,

      validate: {
        validator: Number.isInteger,
        message: "Quantity must be an integer",
      },
    },

    price: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isFinite,
    },
  },
  {
    _id: false,
  }
);

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    orderId: {
      type: String,
      required: true,
      unique: true,
    },

    customerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },

    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    items: {
      type: [orderItemSchema],
      required: true,

      validate: {
        validator: (items) =>
          items.length > 0 &&
          items.length <= MAX_ORDER_ITEMS,

        message: "Invalid number of order items",
      },
    },

    totalPrice: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isFinite,
    },

    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "pending",
    },

    whatsappMessage: String,
  },
  {
    timestamps: true,
  }
);

orderSchema.index({
  user: 1,
  createdAt: -1,
});

export default mongoose.model(
  "Order",
  orderSchema
);