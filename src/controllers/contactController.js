import Contact from "../models/Contact.js";

export const createContact =
  async (req, res) => {
    try {
      const {
        name,
        email,
        phone,
        message,
      } = req.body;

      const contact =
        await Contact.create({
          name,
          email,
          phone,
          message,
        });

      res.status(201).json({
        success: true,
        contact,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

export const getContacts =
  async (req, res) => {
    try {
      const contacts =
        await Contact.find().sort({
          createdAt: -1,
        });

      res.json({
        success: true,
        contacts,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

export const updateContactStatus =
  async (req, res) => {
    try {
      const { status } =
        req.body;

      const contact =
        await Contact.findByIdAndUpdate(
          req.params.id,
          { status },
          { new: true }
        );

      res.json({
        success: true,
        contact,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

export const deleteContact =
  async (req, res) => {
    try {
      await Contact.findByIdAndDelete(
        req.params.id
      );

      res.json({
        success: true,
        message:
          "Contact deleted successfully",
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };