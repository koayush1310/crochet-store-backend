import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

const app = express();

const PORT = process.env.PORT || 5000;

// ==========================================
// REVERSE PROXY CONFIGURATION
// Same behaviour as production
// ==========================================

const proxyHops = Number(
  process.env.TRUST_PROXY_HOPS || 0
);

if (
  !Number.isSafeInteger(proxyHops) ||
  proxyHops < 0
) {
  throw new Error(
    "Invalid TRUST_PROXY_HOPS configuration"
  );
}

app.set("trust proxy", proxyHops || false);

app.use(helmet());

// ==========================================
// TEMPORARY PROXY DIAGNOSTICS
// ==========================================

app.use((req, res, next) => {
  if (req.path === "/api/categories") {
    console.log("PROXY_DIAGNOSTICS", {
      trustProxy: app.get("trust proxy"),
      detectedIP: req.ip,
      trustedIPs: req.ips,
      forwardedFor: req.get("x-forwarded-for"),
      remoteAddress: req.socket.remoteAddress,
    });
  }

  next();
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Rate Limit Testing Server",
    environment: "staging",
  });
});

// ==========================================
// TEST RATE LIMITER
// ==========================================

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,

  max: 10,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many requests. Please try again later.",
  },
});

// ==========================================
// APPLY RATE LIMITER
// ==========================================

app.use("/api", apiLimiter);

// ==========================================
// MOCK API ENDPOINTS
// ==========================================

app.get("/api/categories", (req, res) => {
  res.json({
    success: true,
    endpoint: "categories",
    limit: req.rateLimit.limit,
    used: req.rateLimit.used,
    remaining: req.rateLimit.remaining,
  });
});

app.get("/api/products", (req, res) => {
  res.json({
    success: true,
    endpoint: "products",
    limit: req.rateLimit.limit,
    used: req.rateLimit.used,
    remaining: req.rateLimit.remaining,
  });
});

// ==========================================
// 404 HANDLER
// ==========================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, "0.0.0.0", () => {
  console.log("Rate Limit Testing Server");
  console.log(`Server running on port ${PORT}`);
  console.log(`Trusted proxy hops: ${proxyHops}`);
});