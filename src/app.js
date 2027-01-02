
import express from "express";
import cors from "cors";
import morgan from "morgan";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { createHmac, randomBytes } from "node:crypto";

import authRoutes from "./routes/authRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";

import errorMiddleware from "./middleware/errorMiddleware.js";

const app = express();

// ==========================================
// REVERSE PROXY CONFIGURATION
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

// ==========================================
// SECURITY HEADERS
// ==========================================

app.use(helmet());

// ==========================================
// TEMPORARY PRODUCTION PROXY DIAGNOSTICS
// ==========================================

const diagnosticSecret = randomBytes(32);

const fingerprint = (value) => {
  if (!value) return null;

  return createHmac("sha256", diagnosticSecret)
    .update(String(value))
    .digest("hex")
    .slice(0, 16);
};

console.log(
  "Configured trusted proxy hops:",
  app.get("trust proxy")
);

app.use((req, res, next) => {
  const testId = req.query.test;

  if (
    req.method === "GET" &&
    req.path === "/api/categories" &&
    ["A1", "A2", "B1", "B2"].includes(testId)
  ) {
    const cloudflareIP = req.get("cf-connecting-ip");

    const forwardedFor = (
      req.get("x-forwarded-for") || ""
    )
      .split(",")
      .map((ip) => ip.trim())
      .filter(Boolean);

    res.once("finish", () => {
      console.log("PRODUCTION_PROXY_DIAGNOSTICS", {
        testId,
        trustProxy: app.get("trust proxy"),
        detectedIP: fingerprint(req.ip),

        rateLimitKey: fingerprint(
          req.ip ? ipKeyGenerator(req.ip) : null
        ),

        cloudflareIP: fingerprint(cloudflareIP),

        ipMatches: Boolean(
          cloudflareIP && req.ip === cloudflareIP
        ),

        forwardedCount: forwardedFor.length,
        forwardedIPs: forwardedFor.map(fingerprint),

        remoteAddress: fingerprint(
          req.socket.remoteAddress
        ),

        statusCode: res.statusCode,

        rateLimitRemaining:
          res.getHeader("ratelimit-remaining"),

        rateLimitReset:
          res.getHeader("ratelimit-reset"),
      });
    });
  }

  next();
});

// ==========================================
// CORS CONFIGURATION
// ==========================================

if (!process.env.CLIENT_URL?.trim()) {
  throw new Error(
    "CLIENT_URL is not configured"
  );
}

const allowedOrigins = new Set(
  process.env.CLIENT_URL
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use((req, res, next) => {
  const origin = req.get("Origin");

  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({
      success: false,
      message: "Origin not allowed",
    });
  }

  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      callback(
        null,
        Boolean(
          origin && allowedOrigins.has(origin)
        )
      );
    },

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);

// ==========================================
// REQUEST LOGGING
// ==========================================

app.use(morgan("dev"));

// ==========================================
// GENERAL MIDDLEWARE
// ==========================================

app.use(express.json());

app.use(
  express.urlencoded({
    extended: true,
  })
);

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Custome & Co API Running",
  });
});

// ==========================================
// GENERAL API RATE LIMITER
// ==========================================

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  max: 1000,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many requests. Please try again later.",
  },
});

// ==========================================
// LOGIN RATE LIMITER
// ==========================================

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  max: 20,

  skipSuccessfulRequests: true,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many login attempts. Please try again after 15 minutes.",
  },
});

// ==========================================
// REGISTRATION RATE LIMITER
// ==========================================

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,

  max: 10,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many registration attempts. Please try again later.",
  },
});

// ==========================================
// APPLY RATE LIMITERS
// ==========================================

app.use("/api", apiLimiter);

app.post(
  "/api/auth/login",
  loginLimiter
);

app.post(
  "/api/auth/register",
  registerLimiter
);

// ==========================================
// API ROUTES
// ==========================================

app.use("/api/auth", authRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/products", productRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/contact", contactRoutes);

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
// ERROR MIDDLEWARE
// ==========================================

app.use(errorMiddleware);

export default app;
