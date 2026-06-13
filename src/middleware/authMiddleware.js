import jwt from "jsonwebtoken";

const authMiddleware = (
  req,
  res,
  next
) => {
  let token;

  console.log(
    "Authorization Header:",
    req.headers.authorization
  );

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith(
      "Bearer"
    )
  ) {
    try {
      token =
        req.headers.authorization.split(
          " "
        )[1];

      console.log(
        "Received Token:",
        token
      );

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      console.log(
        "Decoded Token:",
        decoded
      );

      req.user = decoded;

      next();
    } catch (error) {
      console.log(
        "JWT VERIFY ERROR:",
        error.message
      );

      return res.status(401).json({
        success: false,
        message: "Not authorized",
      });
    }
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "No token provided",
    });
  }
};

export default authMiddleware;