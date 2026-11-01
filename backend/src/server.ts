import { createApp } from "./app";
import { config, validateEnv } from "./config/env";
import { logger } from "./utils/logger";
import { EmailService } from "./services/email.service";

// Validate environment variables at application startup
validateEnv();

const app = createApp();
const PORT = config.PORT || 4000;

const server = app.listen(PORT, async () => {
  logger.info(`🚀 Prefix4Mock Dedicated Backend Server listening on port ${PORT}`);
  logger.info(`Environment: ${config.NODE_ENV}`);
  logger.info(`Health check: http://localhost:${PORT}/api/health`);
  
  // Verify Gmail SMTP Mailer connection
  await EmailService.verifyConnection();
});

// Graceful shutdown
process.on("SIGTERM", () => {
  logger.info("SIGTERM received, closing server gracefully...");
  server.close(() => {
    logger.info("Server closed successfully.");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  logger.info("SIGINT received, closing server gracefully...");
  server.close(() => {
    logger.info("Server closed successfully.");
    process.exit(0);
  });
});
