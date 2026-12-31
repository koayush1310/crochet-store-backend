import mongoose from "mongoose";

import Order, {
  MAX_ORDER_ITEMS,
  MAX_ITEM_QUANTITY,
  ORDER_STATUSES,
} from "../models/Order.js";

import Product from "../models/Product.js";

import generateOrderId from "../utils/generateOrderId.js";

// ==========================================
// HELPERS
// ==========================================

const cleanText = (value, maxLength) => {
  if (typeof value !== "string") {
    return null;
  }

  const text = value
    .trim()
    .replace(/\s+/g, " ");

  if (
    !text ||
    text.length > maxLength ||
    /[\u0000-\u001f\u007f]/.test(text)
  ) {
    return null;
  }

  return text;
};

const isValidPhone = (phone) => {
  if (
    !phone ||
    !/^\+?[0-9 ()-]+$/.test(phone)
  ) {
    return false;
  }

  const digits = phone.replace(/\D/g, "");

  return (
    digits.length >= 7 &&
    digits.length <= 15
  );
};

const invalidRequest = (res, message) =>
  res.status(400).json({
    success: false,
    message,
  });

// ==========================================
// CREATE ORDER
// ==========================================

export const createOrder = async (req, res) => {
  try {
    const body = req.body ?? {};

    const customerName = cleanText(
      body.customerName,
      100
    );

    const phone = cleanText(
      body.phone,
      30
    );

    const address = cleanText(
      body.address,
      500
    );

    const items = body.items;

    // Validate customer details

    if (!customerName) {
      return invalidRequest(
        res,
        "Please enter a valid customer name"
      );
    }

    if (!isValidPhone(phone)) {
      return invalidRequest(
        res,
        "Please enter a valid phone number"
      );
    }

    if (!address) {
      return invalidRequest(
        res,
        "Please enter a valid delivery address"
      );
    }

    // Validate order items

    if (
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > MAX_ORDER_ITEMS
    ) {
      return invalidRequest(
        res,
        `An order must contain between 1 and ${MAX_ORDER_ITEMS} products`
      );
    }

    const requestedItems = [];
    const productIds = new Set();

    for (const item of items) {
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.product !== "string" ||
        !mongoose.isObjectIdOrHexString(item.product)
      ) {
        return invalidRequest(
          res,
          "Invalid product ID"
        );
      }

      if (
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > MAX_ITEM_QUANTITY
      ) {
        return invalidRequest(
          res,
          `Quantity must be between 1 and ${MAX_ITEM_QUANTITY}`
        );
      }

      const productId =
        item.product.toLowerCase();

      if (productIds.has(productId)) {
        return invalidRequest(
          res,
          "Duplicate products are not allowed"
        );
      }

      productIds.add(productId);

      requestedItems.push({
        product: productId,
        quantity: item.quantity,
      });
    }

    // Fetch actual products from MongoDB

    const products = await Product.find({
      _id: {
        $in: [...productIds],
      },
    })
      .select("_id name price images")
      .lean();

    if (products.length !== productIds.size) {
      return res.status(404).json({
        success: false,
        message:
          "One or more products are no longer available",
      });
    }

    const productMap = new Map(
      products.map((product) => [
        product._id.toString(),
        product,
      ])
    );

    // Build verified order items

    const verifiedItems = [];

    let totalPaise = 0;

    for (const item of requestedItems) {
      const product = productMap.get(
        item.product
      );

      if (
        !Number.isFinite(product.price) ||
        product.price < 0
      ) {
        return res.status(409).json({
          success: false,
          message:
            "A product has an invalid price. Please contact support.",
        });
      }

      // Calculate money using integer paise

      const unitPricePaise = Math.round(
        product.price * 100
      );

      const lineTotalPaise =
        unitPricePaise * item.quantity;

      if (
        !Number.isSafeInteger(unitPricePaise) ||
        !Number.isSafeInteger(lineTotalPaise) ||
        !Number.isSafeInteger(
          totalPaise + lineTotalPaise
        )
      ) {
        return invalidRequest(
          res,
          "Invalid order amount"
        );
      }

      totalPaise += lineTotalPaise;

      verifiedItems.push({
        product: product._id,

        name: product.name,

        image:
          product.images?.[0]?.url || "",

        quantity: item.quantity,

        price: unitPricePaise / 100,
      });
    }

    const totalPrice = totalPaise / 100;

    // Validate business WhatsApp number

    const whatsappNumber =
      process.env.WHATSAPP_NUMBER
        ?.trim()
        .replace(/^\+/, "");

    if (
      !whatsappNumber ||
      !/^[1-9]\d{6,14}$/.test(whatsappNumber)
    ) {
      console.error(
        "Invalid business WhatsApp configuration"
      );

      return res.status(500).json({
        success: false,
        message: "Ordering service is unavailable",
      });
    }

    const orderId = generateOrderId();

    // Generate WhatsApp message
    // using verified server-side values

    let message =
      "🧶 Custome & Co Order\n\n";

    message += `Order ID: ${orderId}\n\n`;

    message += "Products:\n";

    verifiedItems.forEach((item) => {
      const name = item.name.replace(
        /\s+/g,
        " "
      );

      const lineTotal = (
        Math.round(item.price * 100) *
        item.quantity /
        100
      ).toFixed(2);

      message +=
        `${name} × ${item.quantity}` +
        ` - ₹${lineTotal}\n`;
    });

    message += "\nCustomer Details:\n";

    message += `Name: ${customerName}\n`;

    message += `Phone: ${phone}\n`;

    message += `Address: ${address}\n\n`;

    message +=
      `Total: ₹${totalPrice.toFixed(2)}`;

    const whatsappUrl =
      `https://wa.me/${whatsappNumber}` +
      `?text=${encodeURIComponent(message)}`;

    // Store verified order in MongoDB

    const order = await Order.create({
      user: req.user.id,

      orderId,

      customerName,

      phone,

      address,

      items: verifiedItems,

      totalPrice,

      status: "pending",

      whatsappMessage: message,
    });

    return res.status(201).json({
      success: true,
      order,
      whatsappUrl,
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "Unable to generate a unique order. Please try again.",
      });
    }

    console.error("Order creation failed");

    return res.status(500).json({
      success: false,
      message: "Unable to create order",
    });
  }
};

// ==========================================
// GET ALL ORDERS - ADMIN ONLY
// ==========================================

export const getOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .sort({
        createdAt: -1,
      });

    return res.json({
      success: true,
      orders,
    });

  } catch {
    console.error("Fetching orders failed");

    return res.status(500).json({
      success: false,
      message: "Unable to fetch orders",
    });
  }
};

// ==========================================
// UPDATE ORDER STATUS - ADMIN ONLY
// ==========================================

export const updateOrderStatus =
  async (req, res) => {
    try {
      const { status } = req.body ?? {};

      if (
        typeof status !== "string" ||
        !ORDER_STATUSES.includes(status)
      ) {
        return invalidRequest(
          res,
          "Invalid order status"
        );
      }

      if (
        !mongoose.isObjectIdOrHexString(
          req.params.id
        )
      ) {
        return invalidRequest(
          res,
          "Invalid order ID"
        );
      }

      const order =
        await Order.findByIdAndUpdate(
          req.params.id,

          {
            $set: {
              status,
            },
          },

          {
            new: true,
            runValidators: true,
          }
        );

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      return res.json({
        success: true,
        order,
      });

    } catch {
      console.error(
        "Order status update failed"
      );

      return res.status(500).json({
        success: false,
        message: "Unable to update order status",
      });
    }
  };

// ==========================================
// GET CUSTOMER'S OWN ORDERS
// ==========================================

export const getMyOrders =
  async (req, res) => {
    try {
      const orders = await Order.find({
        user: req.user.id,
      }).sort({
        createdAt: -1,
      });

      return res.json({
        success: true,
        orders,
      });

    } catch {
      console.error(
        "Fetching customer orders failed"
      );

      return res.status(500).json({
        success: false,
        message: "Unable to fetch your orders",
      });
    }
  };