import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Order from "../models/Order.js";
import User from "../models/User.js";

export const getDashboardStats = async (
  req,
  res
) => {
  try {
    const totalProducts =
      await Product.countDocuments();

    const totalCategories =
      await Category.countDocuments();

    const totalOrders =
      await Order.countDocuments();

    const totalCustomers =
      await User.countDocuments({
        role: "user",
      });

    const revenueData =
      await Order.aggregate([
        {
          $match: {
            status: {
              $ne: "cancelled",
            },
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: {
              $sum: "$totalPrice",
            },
          },
        },
      ]);

    const totalRevenue =
      revenueData[0]?.totalRevenue || 0;

    res.json({
      success: true,
      stats: {
        totalProducts,
        totalCategories,
        totalOrders,
        totalCustomers,
        totalRevenue,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to load dashboard statistics",
    });
  }
};

export const getRecentOrders =
  async (req, res) => {
    try {
      const orders = await Order.find()
        .select(
          "orderId customerName status totalPrice createdAt"
        )
        .sort({
          createdAt: -1,
        })
        .limit(10);

      res.json({
        success: true,
        orders,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Unable to fetch recent orders",
      });
    }
  };

export const getMonthlyRevenue =
  async (req, res) => {
    try {
      const revenue =
        await Order.aggregate([
          {
            $match: {
              status: {
                $ne: "cancelled",
              },
            },
          },
          {
            $group: {
              _id: {
                month: {
                  $month:
                    "$createdAt",
                },
                year: {
                  $year:
                    "$createdAt",
                },
              },
              revenue: {
                $sum:
                  "$totalPrice",
              },
            },
          },
          {
            $sort: {
              "_id.year": 1,
              "_id.month": 1,
            },
          },
        ]);

      res.json({
        success: true,
        revenue,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Unable to fetch monthly revenue",
      });
    }
  };

export const getTopProducts =
  async (req, res) => {
    try {
      const topProducts =
        await Order.aggregate([
          {
            $unwind: "$items",
          },
          {
            $group: {
              _id:
                "$items.product",
              totalSold: {
                $sum:
                  "$items.quantity",
              },
            },
          },
          {
            $sort: {
              totalSold: -1,
            },
          },
          {
            $limit: 5,
          },
        ]);

      res.json({
        success: true,
        topProducts,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Unable to fetch top products",
      });
    }
  };