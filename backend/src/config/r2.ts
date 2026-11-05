import { S3Client } from "@aws-sdk/client-s3";
import { config } from "./env";

const accountId = config.R2_ACCOUNT_ID;
const endpoint =
  config.R2_ENDPOINT ||
  (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);

export const R2_BUCKET = config.R2_BUCKET_NAME || "prefix4mock";
export const R2_PUBLIC_URL = config.R2_PUBLIC_URL?.replace(/\/+$/, "") || "";

export function isR2Configured(): boolean {
  return Boolean(
    config.R2_ACCESS_KEY_ID &&
      config.R2_SECRET_ACCESS_KEY &&
      (endpoint || accountId)
  );
}

export const r2Client = new S3Client({
  region: "auto",
  endpoint: endpoint,
  credentials: {
    accessKeyId: config.R2_ACCESS_KEY_ID || "",
    secretAccessKey: config.R2_SECRET_ACCESS_KEY || "",
  },
  forcePathStyle: true, // Recommended for S3-compatible endpoints like R2
});

