import Wishlist, {
  MAX_WISHLIST_ITEMS,
} from "../models/Wishlist.js";

import Product from "../models/Product.js";

import {
  CatalogError,
  isValidId,
} from "../utils/catalogValidation.js";

import handleApiError from "../utils/handleApiError.js";

// ==========================================
// GET WISHLIST
// ==========================================

export const getWishlist =
  async (req, res) => {
    try {
      const wishlist =
        await Wishlist.findOne({
          user: req.user.id,
        })
          .populate("products")
          .lean();

      return res.json({
        success: true,

        wishlist: wishlist || {
          user: req.user.id,
          products: [],
        },
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to fetch wishlist"
      );
    }
  };

// ==========================================
// ADD PRODUCT TO WISHLIST
// ==========================================

export const addToWishlist =
  async (req, res) => {
    try {
      const { productId } = req.params;

      if (!isValidId(productId)) {
        throw new CatalogError(
          "Invalid product ID"
        );
      }

      const productExists =
        await Product.exists({
          _id: productId,
        });

      if (!productExists) {
        throw new CatalogError(
          "Product not found",
          404
        );
      }

      // Create wishlist if it does not exist

      try {
        await Wishlist.updateOne(
          {
            user: req.user.id,
          },

          {
            $setOnInsert: {
              user: req.user.id,
              products: [],
            },
          },

          {
            upsert: true,
          }
        );

      } catch (error) {
        // Another request may have created it

        if (error.code !== 11000) {
          throw error;
        }
      }

      // Atomically add product
      // without creating duplicate entries

      const wishlist =
        await Wishlist.findOneAndUpdate(
          {
            user: req.user.id,

            $or: [
              {
                products: productId,
              },
              {
                [`products.${MAX_WISHLIST_ITEMS - 1}`]: {
                  $exists: false,
                },
              },
            ],
          },

          {
            $addToSet: {
              products: productId,
            },
          },

          {
            new: true,
            runValidators: true,
          }
        );

      if (!wishlist) {
        throw new CatalogError(
          `Wishlist cannot contain more than ${MAX_WISHLIST_ITEMS} products`,
          409
        );
      }

      return res.json({
        success: true,
        wishlist,
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to add product to wishlist"
      );
    }
  };

// ==========================================
// REMOVE PRODUCT FROM WISHLIST
// ==========================================

export const removeFromWishlist =
  async (req, res) => {
    try {
      const { productId } = req.params;

      if (!isValidId(productId)) {
        throw new CatalogError(
          "Invalid product ID"
        );
      }

      const wishlist =
        await Wishlist.findOneAndUpdate(
          {
            user: req.user.id,
          },

          {
            $pull: {
              products: productId,
            },
          },

          {
            new: true,
          }
        );

      return res.json({
        success: true,

        wishlist: wishlist || {
          user: req.user.id,
          products: [],
        },
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to remove product from wishlist"
      );
    }
  };