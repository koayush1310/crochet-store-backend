import "dotenv/config";

import app from "./src/app.js";
import connectDB from "./src/config/db.js";

import Wishlist from "./src/models/Wishlist.js";
import Review from "./src/models/Review.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    await Wishlist.createIndexes();
    await Review.createIndexes();

    console.log(
      "Security database indexes verified"
    );

    app.listen(PORT, "0.0.0.0", () => {
      console.log(
        `Server running on port ${PORT}`
      );
    });

  } catch (error) {
    console.error(
      "Server startup failed:",
      error.name
    );

    process.exit(1);
  }
};

startServer();