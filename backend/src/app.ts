import express, { Application, Request, Response } from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { corsMiddleware } from "./middleware/cors.middleware";
import { errorHandler } from "./middleware/error.middleware";
import { requestLogger } from "./middleware/request-logger";
import { apiRouter } from "./routes";
import { sendError } from "./utils/response";

export function createApp(): Application {
  const app = express();

  // Security Headers
  app.use(helmet());

  // CORS
  app.use(corsMiddleware);

  // Request Logging with sensitive redaction
  app.use(requestLogger);

  // Cookie Parser
  app.use(cookieParser());

  // Raw body parser for ALL webhook signature checks before standard JSON parsing
  app.use("/api/webhooks", express.raw({ type: "application/json" }));

  // Standard body parsers for json and urlencoded data
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ extended: true, limit: "15mb" }));

  // API router
  app.use("/api", apiRouter);

  // 404 handler
  app.use((req: Request, res: Response) => {
    sendError(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
  });

  // Centralized error handler
  app.use(errorHandler);

  return app;
}
