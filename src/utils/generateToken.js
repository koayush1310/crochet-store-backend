
import jwt from "jsonwebtoken";

const generateToken = (
  id,
  role,
  tokenVersion = 0
) => {
  return jwt.sign(
    {
      id,
      role,
      tokenVersion,
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: "30d",
    }
  );
};

export default generateToken;
