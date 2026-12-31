
import crypto from "crypto";

const hashOTP = (otp, email, purpose) => {
  const secret = process.env.OTP_SECRET;

  if (!secret) {
    throw new Error("OTP secret is missing");
  }

  return crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify([email, purpose, otp]))
    .digest("hex");
};

export default hashOTP;
