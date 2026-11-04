import { PrismaClient } from "@prisma/client";
import { config } from "./env";
import { logger } from "../utils/logger";

let prismaInstance: PrismaClient | null = null;

/**
 * Returns the singleton PrismaClient instance connected to PostgreSQL.
 * Reuses a single shared connection pool and prevents multiple client instances.
 */
export function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    let connectionUrl = config.DATABASE_URL;

    // Ensure special characters in database URL password (like @) are properly percent-encoded for standard URL parsers
    if (connectionUrl && connectionUrl.includes("@") && connectionUrl.split("@").length > 2) {
      try {
        new URL(connectionUrl);
      } catch {
        const lastAtIndex = connectionUrl.lastIndexOf("@");
        const protocolEnd = connectionUrl.indexOf("://") + 3;
        const userInfo = connectionUrl.substring(protocolEnd, lastAtIndex);
        const hostAndRest = connectionUrl.substring(lastAtIndex + 1);
        const [user, ...pwdParts] = userInfo.split(":");
        const pwd = pwdParts.join(":");
        connectionUrl = `${connectionUrl.substring(0, protocolEnd)}${user}:${encodeURIComponent(pwd)}@${hostAndRest}`;
      }
    }

    prismaInstance = new PrismaClient({
      datasources: {
        db: {
          url: connectionUrl,
        },
      },
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });

    logger.info("[Prisma] Singleton PrismaClient initialized.");
  }

  return prismaInstance;
}

export const prisma = getPrismaClient();

/**
 * Gracefully disconnects PrismaClient on application shutdown.
 */
export async function closePrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
    logger.info("[Prisma] PrismaClient disconnected.");
  }
}

