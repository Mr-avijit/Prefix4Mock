import http from "http";
import { createApp } from "./app";
import { config, validateEnv } from "./config/env";
import { closeDbPool } from "./config/db";
import { logger } from "./utils/logger";
import { EmailService } from "./services/email.service";
import { QuizKeyService } from "./services/quiz-key.service";
import { WebSocketService } from "./services/websocket.service";
import { ReservationService } from "./services/reservation.service";

// Validate environment variables and cryptographic configuration at application startup
validateEnv();
QuizKeyService.validateConfig();

const app = createApp();
const PORT = Number(config.PORT) || 4000;
const server = http.createServer(app);
// Keep idle keep-alive sockets open longer than downstream reverse proxies / Next.js rewrites
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

// Initialize real-time WebSocket service attached to the HTTP server
WebSocketService.init(server);

// Handle server startup errors (including EADDRINUSE and EACCES)
server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    logger.error(
      `[SERVER] Port ${PORT} is already in use. An existing process may already be running. Inspect the listener before starting another instance.`
    );
  } else if (err.code === "EACCES") {
    logger.error(`[SERVER] Permission denied to bind to port ${PORT} (EACCES).`);
  } else {
    logger.error(`[SERVER] Failed to start server on port ${PORT}: ${err.message || err}`);
  }
  process.exit(1);
});

// Single server start
server.listen(PORT, async () => {
  logger.info(`🚀 Prefix4Mock Dedicated Backend Server listening on port ${PORT}`);
  logger.info(`Environment: ${config.NODE_ENV}`);
  logger.info(`Health check: http://localhost:${PORT}/api/health`);

  // Verify Gmail SMTP Mailer connection
  try {
    await EmailService.verifyConnection();
  } catch (emailErr: any) {
    logger.warn(`[EmailService] SMTP verification warning: ${emailErr.message || emailErr}`);
  }

  // Start background question reservation lease cleanup worker
  try {
    ReservationService.startCleanupWorker();
  } catch (cleanupErr: any) {
    logger.warn(`[ReservationService] Failed to start cleanup worker: ${cleanupErr.message || cleanupErr}`);
  }
});

// Graceful shutdown handling
let isShuttingDown = false;

async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`[SERVER] ${signal} received, closing HTTP server gracefully...`);

  // Stop background reservation lease cleanup worker
  try {
    ReservationService.stopCleanupWorker();
  } catch (err: any) {
    logger.warn(`[ReservationService] Error stopping cleanup worker: ${err.message || err}`);
  }

  // Force close after 10 seconds if connections refuse to drain
  const forceExitTimeout = setTimeout(() => {
    logger.error("[SERVER] Graceful shutdown timed out after 10s. Forcing exit.");
    process.exit(1);
  }, 10000);
  forceExitTimeout.unref();

  server.close(async () => {
    logger.info("[SERVER] HTTP server closed. Draining database connections...");
    try {
      await closeDbPool();
      logger.info("[SERVER] PostgreSQL pool closed successfully.");
    } catch (dbErr: any) {
      logger.error(`[SERVER] Error closing PostgreSQL pool: ${dbErr.message || dbErr}`);
    }
    logger.info("[SERVER] Graceful shutdown completed cleanly.");
    process.exit(0);
  });
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
