import Order from "../models/Order.js";
import generateOrderId from "../utils/generateOrderId.js";

export const createOrder = async (
  req,
  res
) => {
  try {
    const {
      customerName,
      phone,
      address,
      items,
    } = req.body;

    const totalPrice = items.reduce(
      (sum, item) =>
        sum +
        item.price * item.quantity,
      0
    );

    const orderId =
      generateOrderId();

    let message =
      `🧶 Crochet Store Order\n\n`;

    message += `Order ID: ${orderId}\n\n`;

    message += `Products:\n`;

    items.forEach((item) => {
      message += `${item.name} x${item.quantity} - ₹${item.price * item.quantity}\n`;
    });

    message += `\nCustomer Details:\n`;

    message += `Name: ${customerName}\n`;

    message += `Phone: ${phone}\n`;

    message += `Address: ${address}\n\n`;

    message += `Total: ₹${totalPrice}`;

    const whatsappUrl =
      `https://wa.me/${process.env.WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

    const userId = 
      req.user?.id;

    const order =
      await Order.create({
        user: userId,
        orderId,
        customerName,
        phone,
        address,
        items,
        totalPrice,
        whatsappMessage:
          message,
      });

    res.status(201).json({
      success: true,
      order,
      whatsappUrl,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getOrders = async (
  req,
  res
) => {
  try {
    const orders =
      await Order.find().sort({
        createdAt: -1,
      });

    res.json({
      success: true,
      orders,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const updateOrderStatus =
  async (req, res) => {
    try {
      const { status } = req.body;

      const order =
        await Order.findByIdAndUpdate(
          req.params.id,
          { status },
          { new: true }
        );

      res.json({
        success: true,
        order,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

export const getMyOrders =
  async (req, res) => {
    try {
      const orders =
        await Order.find({
          user: req.user.id,
        }).sort({
          createdAt: -1,
        });

      res.json({
        success: true,
        orders,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };