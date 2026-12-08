import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { analyzePosition } from "./stockfish.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",").map(x => x.trim()).filter(Boolean);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    // Requests without Origin include health checks and command-line clients.
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed"));
  }
}));
app.use(express.json({ limit: "32kb" }));

app.use("/v1", rateLimit({
  windowMs: 60_000,
  limit: Number(process.env.RATE_LIMIT_PER_MINUTE || 30),
  standardHeaders: "draft-8",
  legacyHeaders: false
}));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "chessassist-api", version: "1.0.0" });
});

// No account, subscription, entitlement, or premium state is used.
// Keep this response as the single source of truth for the extension's free feature list.
app.get("/v1/features", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({
    plan: "free",
    accountsRequired: false,
    features: {
      analysis: true,
      moveExplanations: true,
      puzzles: true,
      lessons: true,
      gameReview: true
    }
  });
});

const analyzeSchema = z.object({
  fen: z.string().min(10).max(120),
  depth: z.number().int().min(1).max(18).default(12),
  multiPv: z.number().int().min(1).max(3).default(1)
}).strict();

app.post("/v1/analyze", async (req, res, next) => {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "invalid_request",
      details: parsed.error.issues.map(i => ({ path: i.path, message: i.message }))
    });
  }

  try {
    const result = await analyzePosition(parsed.data);
    res.set("Cache-Control", "no-store");
    res.json({ ok: true, ...result });
  } catch (error) {
    next(error);
  }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.message === "Origin not allowed") {
    return res.status(403).json({ error: "origin_not_allowed" });
  }
  const status = err.statusCode || 500;
  res.status(status).json({
    error: status === 503 ? "engine_unavailable" : "internal_error",
    message: status < 500 ? err.message : "The analysis service could not complete the request."
  });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`ChessAssist API listening on ${port}`);
});
