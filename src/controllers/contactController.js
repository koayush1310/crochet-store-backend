import Contact, {
  CONTACT_STATUSES,
} from "../models/Contact.js";

import {
  CatalogError,
  isValidId,
  validateBody,
  validateText,
} from "../utils/catalogValidation.js";

import handleApiError from "../utils/handleApiError.js";

// ==========================================
// CREATE CONTACT ENQUIRY
// ==========================================

export const createContact =
  async (req, res) => {
    try {
      validateBody(req.body);

      const name = validateText(
        req.body.name,
        "Name",
        100
      );

      const email = validateText(
        req.body.email,
        "Email",
        254
      ).toLowerCase();

      const phone = validateText(
        req.body.phone,
        "Phone",
        30
      );

      const message = validateText(
        req.body.message,
        "Message",
        2000
      );

      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ) {
        throw new CatalogError(
          "Please enter a valid email address"
        );
      }

      const phoneDigits =
        phone.replace(/\D/g, "");

      if (
        !/^\+?[0-9 ()-]+$/.test(phone) ||
        phoneDigits.length < 7 ||
        phoneDigits.length > 15
      ) {
        throw new CatalogError(
          "Please enter a valid phone number"
        );
      }

      const contact =
        await Contact.create({
          name,
          email,
          phone,
          message,

          status: "new",
        });

      return res.status(201).json({
        success: true,

        message:
          "Message sent successfully",

        contact: {
          _id: contact._id,
          status: contact.status,
        },
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to send message"
      );
    }
  };

// ==========================================
// GET CONTACTS - ADMIN ONLY
// ==========================================

export const getContacts =
  async (req, res) => {
    try {
      const contacts =
        await Contact.find().sort({
          createdAt: -1,
        });

      return res.json({
        success: true,
        contacts,
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to fetch enquiries"
      );
    }
  };

// ==========================================
// UPDATE CONTACT STATUS
// ==========================================

export const updateContactStatus =
  async (req, res) => {
    try {
      const { status } = req.body ?? {};

      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid contact ID"
        );
      }

      if (
        typeof status !== "string" ||
        !CONTACT_STATUSES.includes(status)
      ) {
        throw new CatalogError(
          "Invalid contact status"
        );
      }

      const contact =
        await Contact.findByIdAndUpdate(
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

      if (!contact) {
        throw new CatalogError(
          "Contact enquiry not found",
          404
        );
      }

      return res.json({
        success: true,
        contact,
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to update enquiry"
      );
    }
  };

// ==========================================
// DELETE CONTACT
// ==========================================

export const deleteContact =
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        throw new CatalogError(
          "Invalid contact ID"
        );
      }

      const contact =
        await Contact.findByIdAndDelete(
          req.params.id
        );

      if (!contact) {
        throw new CatalogError(
          "Contact enquiry not found",
          404
        );
      }

      return res.json({
        success: true,

        message:
          "Enquiry deleted successfully",
      });

    } catch (error) {
      return handleApiError(
        res,
        error,
        "Unable to delete enquiry"
      );
    }
  };