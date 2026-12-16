import express from "express";
import helmet from "helmet";
import cors from "cors";
import healthRouter from "./routes/health.routes.js";
import monitorRouter from "./routes/monitor.routes.js";

const app = express();
const configuredClientOrigin =
  process.env.CLIENT_URL || "http://localhost:5173";
const allowedClientOrigins = new Set([configuredClientOrigin]);

if (configuredClientOrigin === "http://localhost:5173") {
  allowedClientOrigins.add("http://127.0.0.1:5173");
} else if (configuredClientOrigin === "http://127.0.0.1:5173") {
  allowedClientOrigins.add("http://localhost:5173");
}

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || allowedClientOrigins.has(origin));
    },
  }),
);
app.use(express.json({ limit: "100kb" }));

app.use("/api/health", healthRouter);
app.use("/api/monitors", monitorRouter);

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = Number(error.status ?? error.statusCode);
  let message = "Internal server error";

  if (error.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON request body";
  } else if (error.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body too large";
  } else if (error.isOperational && Number.isInteger(statusCode) && statusCode < 500) {
    message = error.message;
    if (Array.isArray(error.details)) {
      return res.status(statusCode).json({ error: message, details: error.details });
    }
  } else if (Number.isInteger(statusCode) && statusCode >= 400 && statusCode < 500) {
    message = {
      400: "Bad request",
      401: "Unauthorized",
      403: "Forbidden",
      404: "Not found",
      405: "Method not allowed",
      413: "Request body too large",
      415: "Unsupported media type",
      422: "Unprocessable entity",
      429: "Too many requests",
    }[statusCode] || "Request failed";
  } else {
    statusCode = 500;
  }

  res.status(statusCode).json({ error: message });
});

export default app;
