import {
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import crypto from "crypto";
import path from "path";
import fs from "fs";
import { Readable } from "stream";
import { r2Client, R2_BUCKET, R2_PUBLIC_URL, isR2Configured } from "../config/r2";
import { prisma } from "../config/prisma";

export interface PresignedUploadResult {
  uploadUrl: string;
  key: string;
  expiresIn: number;
}

export interface PresignedDownloadResult {
  downloadUrl: string;
  key: string;
  expiresIn: number;
}

export interface ObjectMetadataResult {
  exists: boolean;
  contentLength?: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
}

export interface VerifiedImageResult {
  width: number;
  height: number;
  format: string;
  size: number;
}

/**
 * Controlled client validation error for malformed, unsupported, empty, or oversized media uploads.
 */
export class MediaValidationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "MediaValidationError";
    this.statusCode = statusCode;
  }
}

/**
 * Distinguishes client-supplied malformed/corrupt/unsupported image binary errors from Sharp/libvips
 * infrastructure or OS failures (such as OOM or I/O faults) that must remain HTTP 500.
 */
function isSharpClientImageError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || "");
  if (!msg) return false;

  if (/out of memory|enomem|emfile|cannot allocate|allocate|permission denied|eacces|enoent|no such file|eperm|eio/i.test(msg)) {
    return false;
  }

  return (
    /input buffer (contains unsupported|has corrupt|is missing|is empty)/i.test(msg) ||
    /unsupported image format/i.test(msg) ||
    /corrupt header|premature end|contains no image|invalid image|bad seek|end of (input )?file/i.test(msg) ||
    /vipspng|vipsjpeg|libpng|libjpeg|gifload|webpload|heifload|svgload|tiff|pngload|jpegload|magickload|unable to write to target/i.test(msg)
  );
}

export type MediaContext = "statement" | "option" | "explanation" | "general";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export const LIBRARY_ALLOWED_MIME_TYPES = new Set([
  // Documents
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/csv",
  "application/csv",
  // Images
  "image/jpeg",
  "image/png",
  "image/webp",
  // Archives
  "application/zip",
  "application/x-zip-compressed",
]);

export const LIBRARY_ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".csv",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".zip",
]);

export const LIBRARY_MAX_FILE_SIZES: Record<string, number> = {
  pdf: 50 * 1024 * 1024,      // 50 MB
  doc: 30 * 1024 * 1024,      // 30 MB
  docx: 30 * 1024 * 1024,     // 30 MB
  xls: 30 * 1024 * 1024,      // 30 MB
  xlsx: 30 * 1024 * 1024,     // 30 MB
  ppt: 50 * 1024 * 1024,      // 50 MB
  pptx: 50 * 1024 * 1024,     // 50 MB
  csv: 20 * 1024 * 1024,      // 20 MB
  jpg: 15 * 1024 * 1024,      // 15 MB
  jpeg: 15 * 1024 * 1024,     // 15 MB
  png: 15 * 1024 * 1024,      // 15 MB
  webp: 15 * 1024 * 1024,     // 15 MB
  zip: 100 * 1024 * 1024,     // 100 MB
  default: 50 * 1024 * 1024,  // 50 MB
};

export class StorageService {
  /**
   * Validate announcement attachment file MIME type, extension, and size
   */
  static validateAnnouncementFile(
    mimeType: string,
    filename: string,
    fileSizeBytes?: number
  ): { valid: boolean; error?: string; ext: string; cleanExt: string } {
    const ext = path.extname(filename).toLowerCase();
    const cleanExt = ext.replace(/^\./, "").toLowerCase();

    if (!LIBRARY_ALLOWED_EXTENSIONS.has(ext)) {
      return {
        valid: false,
        error: `Unsupported attachment extension (${ext}). Allowed formats: pdf, doc, docx, xls, xlsx, ppt, pptx, csv, zip, jpg, png, webp`,
        ext,
        cleanExt,
      };
    }

    if (!LIBRARY_ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
      return {
        valid: false,
        error: `Unsupported MIME type (${mimeType}). Please upload a valid document or image.`,
        ext,
        cleanExt,
      };
    }

    const maxSize = cleanExt === "pdf" ? 50 * 1024 * 1024 : (LIBRARY_MAX_FILE_SIZES[cleanExt] || 30 * 1024 * 1024);
    if (fileSizeBytes && fileSizeBytes > maxSize) {
      const maxSizeMB = Math.round(maxSize / (1024 * 1024));
      return {
        valid: false,
        error: `Attachment size exceeds the maximum limit of ${maxSizeMB} MB for .${cleanExt} files.`,
        ext,
        cleanExt,
      };
    }

    return { valid: true, ext, cleanExt };
  }

  /**
   * Generate structured storage key for announcement attachment files:
   * announcements/{category}/{yyyy}/{mm}/u_{userId}_{uuid}.{ext}
   */
  static generateAnnouncementStorageKey(category: string, ext: string, userId?: string): string {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const uuid = crypto.randomUUID();
    const cleanExt = ext.startsWith(".") ? ext : `.${ext}`;
    const userPrefix = userId ? `u_${userId.replace(/[^a-zA-Z0-9_-]/g, "")}_` : "";
    const cleanCategory = (category || "attachments").toLowerCase().replace(/[^a-zA-Z0-9_-]/g, "");
    return `announcements/${cleanCategory}/${year}/${month}/${userPrefix}${uuid}${cleanExt.toLowerCase()}`;
  }

  /**
   * Generate presigned URL for preview (inline) or download (attachment) of announcement files
   */
  static async generateAnnouncementAccessUrl(params: {
    key: string;
    filename: string;
    asAttachment?: boolean;
    expiresInSeconds?: number;
  }): Promise<{ accessUrl: string; expiresIn: number }> {
    if (!this.isConfigured()) {
      throw new Error("Cloudflare R2 is not configured on this server.");
    }

    const expiresIn = params.expiresInSeconds || 1800; // 30 minutes default
    const dispositionType = params.asAttachment ? "attachment" : "inline";
    const safeFilename = encodeURIComponent(params.filename || "announcement-attachment");

    const command = new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: params.key,
      ResponseContentDisposition: `${dispositionType}; filename="${safeFilename}"`,
    });

    const accessUrl = await getSignedUrl(r2Client, command, { expiresIn });

    return {
      accessUrl,
      expiresIn,
    };
  }

  /**
   * Check whether R2 storage is properly configured
   */
  static isConfigured(): boolean {
    return isR2Configured();
  }

  /**
   * Returns true only if the URL is a permanent public CDN URL (never a time-limited presigned URL).
   */
  static isDurablePublicUrl(url: string | null | undefined): boolean {
    if (!url || typeof url !== "string") return false;
    if (url.includes("X-Amz-Signature=") || url.includes("X-Amz-Expires=")) {
      return false;
    }
    if (!R2_PUBLIC_URL) return false;
    return url.startsWith(`${R2_PUBLIC_URL}/`);
  }

  /**
   * Validate MIME type and file extension
   */
  static validateMimeAndExtension(mimeType: string, filename: string): { valid: boolean; error?: string; ext: string } {
    const ext = path.extname(filename).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return {
        valid: false,
        error: `Unsupported file extension (${ext}). Allowed: jpg, jpeg, png, webp, gif`,
        ext,
      };
    }
    if (!ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
      return {
        valid: false,
        error: `Unsupported MIME type (${mimeType}). Allowed: image/jpeg, image/png, image/webp, image/gif`,
        ext,
      };
    }
    return { valid: true, ext };
  }

  /**
   * Generate a unique, structured storage key for question media:
   * questions/{context}/{yyyy}/{mm}/{userPrefix}{uuid}{ext}
   */
  static generateStorageKey(context: MediaContext, ext: string, userId?: string): string {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const uuid = crypto.randomUUID();
    const cleanExt = ext.startsWith(".") ? ext : `.${ext}`;
    const userPrefix = userId ? `u_${userId.replace(/[^a-zA-Z0-9_-]/g, "")}_` : "";
    return `questions/${context}/${year}/${month}/${userPrefix}${uuid}${cleanExt.toLowerCase()}`;
  }

  /**
   * Generate presigned PUT URL for client-side direct upload
   */
  static async generateUploadUrl(params: {
    key: string;
    contentType: string;
    fileSize?: number;
    expiresInSeconds?: number;
  }): Promise<PresignedUploadResult> {
    if (!this.isConfigured()) {
      throw new Error("Cloudflare R2 is not configured on this server.");
    }

    const expiresIn = params.expiresInSeconds || 300; // 5 minutes default
    const command = new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: params.key,
      ContentType: params.contentType,
    });

    const uploadUrl = await getSignedUrl(r2Client, command, { expiresIn });

    return {
      uploadUrl,
      key: params.key,
      expiresIn,
    };
  }

  /**
   * Generate presigned GET URL for secure, time-limited private delivery,
   * or return public CDN URL strictly for approved content when configured.
   */
  static async generateDownloadUrl(params: {
    key: string;
    expiresInSeconds?: number;
    isApproved?: boolean;
  }): Promise<PresignedDownloadResult> {
    // ONLY serve through public CDN if the content is approved AND R2_PUBLIC_URL is configured
    if (params.isApproved && R2_PUBLIC_URL) {
      return {
        downloadUrl: `${R2_PUBLIC_URL}/${params.key}`,
        key: params.key,
        expiresIn: 86400,
      };
    }

    if (!this.isConfigured()) {
      throw new Error("Cloudflare R2 is not configured on this server.");
    }

    const expiresIn = params.expiresInSeconds || 1800; // 30 minutes default for private assets
    const command = new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: params.key,
    });

    const downloadUrl = await getSignedUrl(r2Client, command, { expiresIn });

    return {
      downloadUrl,
      key: params.key,
      expiresIn,
    };
  }

  /**
   * Validate educational library file MIME type, extension, and size
   */
  static validateLibraryFile(
    mimeType: string,
    filename: string,
    fileSizeBytes?: number
  ): { valid: boolean; error?: string; ext: string; cleanExt: string } {
    const ext = path.extname(filename).toLowerCase();
    const cleanExt = ext.replace(/^\./, "").toLowerCase();

    if (!LIBRARY_ALLOWED_EXTENSIONS.has(ext)) {
      return {
        valid: false,
        error: `Unsupported file extension (${ext}). Allowed: pdf, doc, docx, xls, xlsx, ppt, pptx, csv, zip, jpg, png, webp`,
        ext,
        cleanExt,
      };
    }

    if (!LIBRARY_ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
      return {
        valid: false,
        error: `Unsupported MIME type (${mimeType}). Please upload a valid document, image, or archive.`,
        ext,
        cleanExt,
      };
    }

    const maxSize = LIBRARY_MAX_FILE_SIZES[cleanExt] || LIBRARY_MAX_FILE_SIZES.default;
    if (fileSizeBytes && fileSizeBytes > maxSize) {
      const maxSizeMB = Math.round(maxSize / (1024 * 1024));
      return {
        valid: false,
        error: `File size exceeds the limit of ${maxSizeMB} MB for .${cleanExt} files.`,
        ext,
        cleanExt,
      };
    }

    return { valid: true, ext, cleanExt };
  }

  /**
   * Generate structured storage key for library educational files:
   * library/{category}/{yyyy}/{mm}/u_{userId}_{uuid}.{ext}
   */
  static generateLibraryStorageKey(category: string, ext: string, userId?: string): string {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const uuid = crypto.randomUUID();
    const cleanExt = ext.startsWith(".") ? ext : `.${ext}`;
    const userPrefix = userId ? `u_${userId.replace(/[^a-zA-Z0-9_-]/g, "")}_` : "";
    const cleanCategory = (category || "documents").toLowerCase().replace(/[^a-zA-Z0-9_-]/g, "");
    return `library/${cleanCategory}/${year}/${month}/${userPrefix}${uuid}${cleanExt.toLowerCase()}`;
  }

  /**
   * Generate presigned URL for preview (inline) or download (attachment)
   */
  static async generateLibraryAccessUrl(params: {
    key: string;
    filename: string;
    asAttachment?: boolean;
    expiresInSeconds?: number;
  }): Promise<{ accessUrl: string; expiresIn: number }> {
    if (!this.isConfigured()) {
      throw new Error("Cloudflare R2 is not configured on this server.");
    }

    const expiresIn = params.expiresInSeconds || 900; // 15 minutes default for security
    const dispositionType = params.asAttachment ? "attachment" : "inline";
    const safeFilename = encodeURIComponent(params.filename || "resource");

    const command = new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: params.key,
      ResponseContentDisposition: `${dispositionType}; filename="${safeFilename}"`,
    });

    const accessUrl = await getSignedUrl(r2Client, command, { expiresIn });

    return {
      accessUrl,
      expiresIn,
    };
  }

  /**
   * Verify whether an object exists in Cloudflare R2 and retrieve its metadata
   */
  static async headObject(key: string): Promise<ObjectMetadataResult> {
    if (!this.isConfigured()) {
      throw new Error("Cloudflare R2 is not configured on this server.");
    }

    try {
      const command = new HeadObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
      });
      const res = await r2Client.send(command);
      return {
        exists: true,
        contentLength: res.ContentLength,
        contentType: res.ContentType,
        etag: res.ETag,
        lastModified: res.LastModified,
      };
    } catch (err: any) {
      if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) {
        return { exists: false };
      }
      throw err;
    }
  }

  /**
   * Delete an object from Cloudflare R2
   */
  static async deleteObject(key: string): Promise<boolean> {
    if (!this.isConfigured()) {
      console.warn("[StorageService] R2 not configured; skipping object deletion:", key);
      return false;
    }

    try {
      const command = new DeleteObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
      });
      await r2Client.send(command);
      return true;
    } catch (err) {
      console.error("[StorageService] Failed to delete R2 object:", key, err);
      return false;
    }
  }

  /**
   * Verify binary integrity, strip EXIF, resize oversized edges, and optimize image buffer with Sharp.
   */
  static async verifyAndOptimizeBuffer(
    buffer: Buffer
  ): Promise<VerifiedImageResult & { buffer: Buffer }> {
    if (buffer.length === 0) {
      throw new MediaValidationError("Uploaded image payload is empty.", 400);
    }

    if (buffer.length > MAX_FILE_SIZE) {
      throw new MediaValidationError(
        `File size (${(buffer.length / (1024 * 1024)).toFixed(2)} MB) exceeds 5 MB limit.`,
        413
      );
    }

    // Process with Sharp - fails if corrupted or invalid magic bytes
    const image = sharp(buffer);
    let metadata: Awaited<ReturnType<typeof image.metadata>>;
    try {
      metadata = await image.metadata();
    } catch (err) {
      if (isSharpClientImageError(err)) {
        throw new MediaValidationError(
          "Invalid or corrupted image binary. Please upload a valid JPG, PNG, WebP, or GIF image.",
          400
        );
      }
      throw err;
    }

    if (!metadata.format || !["jpeg", "png", "webp", "gif"].includes(metadata.format)) {
      throw new MediaValidationError(
        "Unsupported image format. Allowed formats: JPG, PNG, WebP, GIF.",
        400
      );
    }

    const width = metadata.width || 0;
    const height = metadata.height || 0;
    if (width <= 0 || height <= 0) {
      throw new MediaValidationError(
        "Invalid or corrupted image binary. Image dimensions could not be verified.",
        400
      );
    }

    // Normalize and auto-rotate
    let transformer = image.rotate();

    const MAX_DIMENSION = 2560;
    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      transformer = transformer.resize({
        width: width > height ? MAX_DIMENSION : undefined,
        height: height >= width ? MAX_DIMENSION : undefined,
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    if (metadata.format === "jpeg") {
      transformer = transformer.jpeg({ quality: 85, mozjpeg: true });
    } else if (metadata.format === "png") {
      transformer = transformer.png({ compressionLevel: 8 });
    } else if (metadata.format === "webp") {
      transformer = transformer.webp({ quality: 85 });
    }

    let processedBuffer: Buffer;
    let processedMeta: Awaited<ReturnType<typeof image.metadata>>;
    try {
      processedBuffer = await transformer.toBuffer();
      processedMeta = await sharp(processedBuffer).metadata();
    } catch (err) {
      if (isSharpClientImageError(err)) {
        throw new MediaValidationError(
          "Corrupted or unreadable image data. Please upload a valid JPG, PNG, WebP, or GIF image.",
          400
        );
      }
      throw err;
    }

    return {
      buffer: processedBuffer,
      width: processedMeta.width || width,
      height: processedMeta.height || height,
      format: metadata.format,
      size: processedBuffer.length,
    };
  }

  /**
   * Upload a verified image buffer directly to Cloudflare R2 and confirm persistence via HEAD.
   */
  static async uploadVerifiedImageBuffer(params: {
    key: string;
    buffer: Buffer;
    format: string;
  }): Promise<void> {
    if (!this.isConfigured()) {
      throw new Error("Cloudflare R2 is not configured on this server.");
    }

    const putCmd = new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: params.key,
      Body: params.buffer,
      ContentType: `image/${params.format}`,
    });
    await r2Client.send(putCmd);

    const confirmed = await this.headObject(params.key);
    if (!confirmed.exists) {
      throw new Error(`Failed to confirm persistence of uploaded object for key: ${params.key}`);
    }
  }

  /**
   * Inspect and verify image integrity using Sharp:
   * 1. Fetches binary data from R2
   * 2. Inspects magic bytes and image dimensions
   * 3. Sanitizes EXIF and auto-rotates
   * 4. Enforces maximum resolution (max 2560px on longest edge)
   * 5. Re-uploads optimized image buffer
   */
  static async verifyAndOptimizeImage(key: string): Promise<VerifiedImageResult> {
    if (!this.isConfigured()) {
      throw new Error("Cloudflare R2 is not configured on this server.");
    }

    const getCmd = new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
    });
    const res = await r2Client.send(getCmd);

    if (!res.Body) {
      throw new Error(`Failed to retrieve object body for key: ${key}`);
    }

    let buffer: Buffer;
    if (typeof (res.Body as any).transformToByteArray === "function") {
      const bytes = await (res.Body as any).transformToByteArray();
      buffer = Buffer.from(bytes);
    } else {
      const chunks: Buffer[] = [];
      const stream = res.Body as Readable;
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      buffer = Buffer.concat(chunks);
    }

    const verified = await this.verifyAndOptimizeBuffer(buffer);
    await this.uploadVerifiedImageBuffer({
      key,
      buffer: verified.buffer,
      format: verified.format,
    });

    return {
      width: verified.width,
      height: verified.height,
      format: verified.format,
      size: verified.size,
    };
  }

  /**
   * Schedule an R2 object key in the PostgreSQL-backed persistent cleanup queue
   */
  static async scheduleObjectCleanup(key: string, error?: string): Promise<void> {
    try {
      const existing = await prisma.storage_cleanup_queue.findFirst({
        where: {
          storage_key: key,
          status: { in: ["pending", "failed"] },
        },
      });

      if (existing) {
        await prisma.storage_cleanup_queue.update({
          where: { id: existing.id },
          data: {
            last_error: error || existing.last_error,
            next_retry_at: new Date(Date.now() + 60 * 1000), // Retry in 1 min
            updated_at: new Date(),
          },
        });
      } else {
        await prisma.storage_cleanup_queue.create({
          data: {
            storage_key: key,
            bucket: R2_BUCKET,
            status: "pending",
            attempt_count: 0,
            max_attempts: 5,
            last_error: error || null,
            next_retry_at: new Date(),
          },
        });
      }
    } catch (err) {
      console.error("[StorageService] Failed to schedule object cleanup in PostgreSQL:", err);
    }
  }

  /**
   * Process and retry pending object deletions from the PostgreSQL-backed cleanup queue.
   * Enforces:
   * 1. Safe reference verification (never delete if referenced in question_media)
   * 2. Exponential backoff retry with attempt tracking
   * 3. Max attempt exhaustion protection
   */
  static async processPendingCleanups(
    batchSize = 20
  ): Promise<{ processed: number; deleted: number; cancelled: number; failed: number }> {
    if (!this.isConfigured()) return { processed: 0, deleted: 0, cancelled: 0, failed: 0 };
    let deleted = 0;
    let cancelled = 0;
    let failed = 0;

    try {
      const now = new Date();
      const items = await prisma.storage_cleanup_queue.findMany({
        where: {
          status: { in: ["pending", "failed"] },
          attempt_count: { lt: 5 },
          OR: [{ next_retry_at: null }, { next_retry_at: { lte: now } }],
        },
        take: batchSize,
        orderBy: { created_at: "asc" },
      });

      for (const item of items) {
        // Safe reference verification: Ensure no record in question_media references this key
        const refCount = await prisma.question_media.count({
          where: { storage_key: item.storage_key },
        });

        if (refCount > 0) {
          // Object is still referenced elsewhere in the application! Cancel cleanup.
          await prisma.storage_cleanup_queue.update({
            where: { id: item.id },
            data: {
              status: "cancelled",
              last_error: `Aborted: Storage key is still referenced by ${refCount} active question_media record(s).`,
              completed_at: new Date(),
              updated_at: new Date(),
            },
          });
          cancelled++;
          continue;
        }

        // Attempt deletion from Cloudflare R2
        try {
          const success = await this.deleteObject(item.storage_key);
          if (success) {
            await prisma.storage_cleanup_queue.update({
              where: { id: item.id },
              data: {
                status: "completed",
                attempt_count: item.attempt_count + 1,
                last_error: null,
                completed_at: new Date(),
                updated_at: new Date(),
              },
            });
            deleted++;
          } else {
            const nextAttempts = item.attempt_count + 1;
            const isExhausted = nextAttempts >= item.max_attempts;
            await prisma.storage_cleanup_queue.update({
              where: { id: item.id },
              data: {
                status: isExhausted ? "abandoned" : "failed",
                attempt_count: nextAttempts,
                last_error: "DeleteObject returned false",
                next_retry_at: isExhausted ? null : new Date(Date.now() + Math.pow(2, nextAttempts) * 60 * 1000),
                updated_at: new Date(),
              },
            });
            failed++;
          }
        } catch (delErr: any) {
          const nextAttempts = item.attempt_count + 1;
          const isExhausted = nextAttempts >= item.max_attempts;
          await prisma.storage_cleanup_queue.update({
            where: { id: item.id },
            data: {
              status: isExhausted ? "abandoned" : "failed",
              attempt_count: nextAttempts,
              last_error: delErr?.message || "Failed to delete object from R2",
              next_retry_at: isExhausted ? null : new Date(Date.now() + Math.pow(2, nextAttempts) * 60 * 1000),
              updated_at: new Date(),
            },
          });
          failed++;
        }
      }

      return { processed: items.length, deleted, cancelled, failed };
    } catch (err) {
      console.error("[StorageService] Failed to process pending cleanups:", err);
      return { processed: 0, deleted, cancelled, failed };
    }
  }

  /**
   * Safely attempt object deletion with automatic fallback to persistent PostgreSQL retry queue
   */
  static async deleteObjectSafely(key: string): Promise<boolean> {
    try {
      const success = await this.deleteObject(key);
      if (!success) {
        await this.scheduleObjectCleanup(key, "deleteObject returned false");
      }
      return success;
    } catch (err: any) {
      await this.scheduleObjectCleanup(key, err?.message || "Exception during deleteObject");
      return false;
    }
  }
}
