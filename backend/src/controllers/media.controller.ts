import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { StorageService, MediaContext, MediaValidationError } from "../services/storage.service";
import { r2Client, R2_BUCKET } from "../config/r2";
import { prisma } from "../config/prisma";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import crypto from "crypto";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const UPLOAD_IDEMPOTENCY_TTL_MS = 60_000;

interface CachedUploadResult {
  expiresAt: number;
  promise: Promise<Record<string, any>>;
}

const directUploadIdempotencyCache = new Map<string, CachedUploadResult>();

const MIME_TO_DEFAULT_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

/**
 * Maps controlled client validation errors to their safe HTTP 4xx response while shielding
 * unexpected infrastructure/database errors behind a generic HTTP 500 message.
 */
function resolveMediaErrorResponse(
  err: any,
  fallbackMessage: string
): { statusCode: number; message: string } {
  if (err instanceof MediaValidationError) {
    return { statusCode: err.statusCode, message: err.message };
  }
  if (typeof err?.statusCode === "number" && err.statusCode >= 400 && err.statusCode < 500) {
    return { statusCode: err.statusCode, message: err.message || fallbackMessage };
  }
  return { statusCode: 500, message: fallbackMessage };
}

function readRequestBufferBounded(req: AuthenticatedRequest, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declaredLength = Number(req.headers["content-length"] || "0");
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      const err: any = new Error("File size exceeds the 5 MB limit.");
      err.statusCode = 413;
      reject(err);
      return;
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const cleanup = () => {
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
      req.off("aborted", onAborted);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onData = (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        const err: any = new Error("File size exceeds the 5 MB limit.");
        err.statusCode = 413;
        fail(err);
        return;
      }
      chunks.push(buf);
    };

    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(Buffer.concat(chunks));
    };

    const onError = (err: Error) => {
      fail(err);
    };

    const onAborted = () => {
      const err: any = new Error("Upload connection was interrupted before completion.");
      err.statusCode = 499;
      fail(err);
    };

    req.on("data", onData);
    req.on("end", onEnd);
    req.on("error", onError);
    req.on("aborted", onAborted);
  });
}

export class MediaController {
  /**
   * Authenticated same-origin binary image upload directly through Express -> R2.
   * Eliminates browser R2 CORS preflight failures while enforcing RBAC, magic-byte validation,
   * server-generated keys, 5 MB limit, Sharp optimization, and retry idempotency.
   */
  static async uploadDirect(req: AuthenticatedRequest, res: Response): Promise<void> {
    const user = req.user;
    const requestId = (req.headers["x-request-id"] as string) || crypto.randomUUID();

    try {
      if (!user) {
        sendError(res, "Unauthorized. Authentication required.", 401);
        return;
      }

      if (user.role !== "admin" && user.role !== "expert") {
        sendError(res, "Forbidden. Only admins and experts can upload question media.", 403);
        return;
      }

      const rawContentType = (req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      if (!rawContentType || !MIME_TO_DEFAULT_EXT[rawContentType]) {
        sendError(
          res,
          `Unsupported MIME type (${rawContentType || "unknown"}). Allowed: image/jpeg, image/png, image/webp, image/gif`,
          400
        );
        return;
      }

      const rawContext = String(req.query.context || req.headers["x-media-context"] || "general");
      const validContexts: MediaContext[] = ["statement", "option", "explanation", "general"];
      const validatedContext: MediaContext = validContexts.includes(rawContext as MediaContext)
        ? (rawContext as MediaContext)
        : "general";

      const defaultExt = MIME_TO_DEFAULT_EXT[rawContentType] || ".png";
      const rawFilename = String(
        req.query.filename || req.headers["x-file-name"] || `upload${defaultExt}`
      );
      const safeFilename = decodeURIComponent(rawFilename).replace(/[\r\n]/g, "").slice(0, 180) || `upload${defaultExt}`;
      const questionIdParam = req.query.questionId || req.headers["x-question-id"];
      const questionId = typeof questionIdParam === "string" && questionIdParam.trim() ? questionIdParam.trim() : undefined;

      const validation = StorageService.validateMimeAndExtension(rawContentType, safeFilename);
      if (!validation.valid) {
        sendError(res, validation.error || "Invalid file format.", 400);
        return;
      }

      let question: any = null;
      if (questionId) {
        question = await prisma.questions.findUnique({
          where: { id: questionId },
          select: { id: true, created_by: true, status: true },
        });
        if (!question) {
          sendError(res, "Question not found.", 404);
          return;
        }
        if (user.role !== "admin" && question.created_by !== user.id) {
          sendError(res, "Forbidden. You can only attach media to your own questions.", 403);
          return;
        }
        if (user.role !== "admin" && question.status === "approved") {
          sendError(res, "Forbidden. Approved questions cannot have new media attached by experts.", 403);
          return;
        }
      }

      const idempotencyHeader = String(req.headers["x-upload-idempotency-key"] || "").trim();
      const cacheKey = idempotencyHeader ? `${user.id}::${idempotencyHeader}` : "";
      if (cacheKey) {
        const now = Date.now();
        for (const [k, v] of directUploadIdempotencyCache.entries()) {
          if (v.expiresAt <= now) directUploadIdempotencyCache.delete(k);
        }
        const existingEntry = directUploadIdempotencyCache.get(cacheKey);
        if (existingEntry && existingEntry.expiresAt > now) {
          const cachedPayload = await existingEntry.promise;
          sendSuccess(res, cachedPayload, "Image uploaded and verified successfully.");
          return;
        }
      }

      const rawBuffer = await readRequestBufferBounded(req, MAX_FILE_SIZE);
      if (rawBuffer.length === 0) {
        sendError(res, "Uploaded image file is empty.", 400);
        return;
      }

      const executeUpload = async (): Promise<Record<string, any>> => {
        const verified = await StorageService.verifyAndOptimizeBuffer(rawBuffer);
        const storageKey = StorageService.generateStorageKey(
          validatedContext,
          validation.ext,
          user.id
        );

        await StorageService.uploadVerifiedImageBuffer({
          key: storageKey,
          buffer: verified.buffer,
          format: verified.format,
        });

        const isApproved = question?.status === "approved";
        const downloadInfo = await StorageService.generateDownloadUrl({
          key: storageKey,
          isApproved,
          expiresInSeconds: 1800,
        });

        const durablePublicUrl =
          isApproved && StorageService.isDurablePublicUrl(downloadInfo.downloadUrl)
            ? downloadInfo.downloadUrl
            : null;

        let media: any;
        try {
          media = await prisma.question_media.create({
            data: {
              question_id: questionId || null,
              media_type: "image",
              storage_key: storageKey,
              public_url: durablePublicUrl,
              mime_type: `image/${verified.format}`,
              file_size: BigInt(verified.size),
              width: verified.width,
              height: verified.height,
              alt_text: safeFilename || null,
              created_by: user.id,
            },
          });
        } catch (dbErr) {
          await StorageService.deleteObjectSafely(storageKey).catch(() => {});
          throw dbErr;
        }

        logger.info("[AUDIT] Same-Origin Media Upload Completed", {
          event: "R2_PROXY_IMAGE_UPLOADED",
          timestamp: new Date().toISOString(),
          requestId,
          userId: user.id,
          role: user.role,
          context: validatedContext,
          objectKey: storageKey,
          mediaId: media.id,
          mimeType: `image/${verified.format}`,
          fileSize: verified.size,
          bucket: R2_BUCKET,
          status: "success",
        });

        return {
          id: media.id,
          storageKey,
          url: downloadInfo.downloadUrl,
          downloadUrl: downloadInfo.downloadUrl,
          publicUrl: durablePublicUrl || downloadInfo.downloadUrl,
          width: verified.width,
          height: verified.height,
          fileSize: verified.size,
          mimeType: `image/${verified.format}`,
        };
      };

      const uploadPromise = executeUpload();
      if (cacheKey) {
        directUploadIdempotencyCache.set(cacheKey, {
          expiresAt: Date.now() + UPLOAD_IDEMPOTENCY_TTL_MS,
          promise: uploadPromise,
        });
      }

      try {
        const resultPayload = await uploadPromise;
        sendSuccess(res, resultPayload, "Image uploaded and verified successfully.");
      } catch (err) {
        if (cacheKey) directUploadIdempotencyCache.delete(cacheKey);
        throw err;
      }
    } catch (err: any) {
      const { statusCode, message } = resolveMediaErrorResponse(err, "Failed to upload image.");
      logger.error("[MediaController.uploadDirect] Error:", err?.message || err);
      sendError(res, message, statusCode);
    }
  }
  /**
   * Request a presigned PUT URL for direct client-side upload to Cloudflare R2
   */
  static async requestUploadUrl(req: AuthenticatedRequest, res: Response): Promise<void> {
    const user = req.user;
    const requestId = (req.headers["x-request-id"] as string) || crypto.randomUUID();

    try {
      if (!user) {
        sendError(res, "Unauthorized. Authentication required.", 401);
        return;
      }

      if (user.role !== "admin" && user.role !== "expert") {
        sendError(res, "Forbidden. Only admins and experts can upload question media.", 403);
        return;
      }

      const { context = "general", filename, mimeType, fileSize } = req.body;

      if (!filename || typeof filename !== "string") {
        sendError(res, "A valid 'filename' string is required.", 400);
        return;
      }

      if (!mimeType || typeof mimeType !== "string") {
        sendError(res, "A valid 'mimeType' string is required.", 400);
        return;
      }

      if (fileSize && (typeof fileSize !== "number" || fileSize > MAX_FILE_SIZE)) {
        sendError(res, "File size exceeds the 5 MB limit.", 400);
        return;
      }

      const validContexts: MediaContext[] = ["statement", "option", "explanation", "general"];
      const validatedContext: MediaContext = validContexts.includes(context) ? context : "general";

      const validation = StorageService.validateMimeAndExtension(mimeType, filename);
      if (!validation.valid) {
        sendError(res, validation.error || "Invalid file format.", 400);
        return;
      }

      // Generate key bound to the authenticated user ID for anti-tampering
      const storageKey = StorageService.generateStorageKey(validatedContext, validation.ext, user.id);
      const presigned = await StorageService.generateUploadUrl({
        key: storageKey,
        contentType: mimeType,
        fileSize: typeof fileSize === "number" ? fileSize : undefined,
      });

      // Structured Audit Log (Section 2 - NEVER logs uploadUrl or query parameters)
      logger.info("[AUDIT] Presigned Upload URL Generated", {
        event: "R2_PRESIGNED_UPLOAD_URL_GENERATED",
        timestamp: new Date().toISOString(),
        requestId,
        userId: user.id,
        role: user.role,
        context: validatedContext,
        objectKey: storageKey,
        contentType: mimeType,
        fileSize: typeof fileSize === "number" ? fileSize : undefined,
        expiresInSeconds: presigned.expiresIn,
        bucket: R2_BUCKET,
        status: "success",
      });

      sendSuccess(
        res,
        {
          uploadUrl: presigned.uploadUrl,
          key: storageKey,
          storageKey,
          expiresIn: presigned.expiresIn,
        },
        "Upload authorization prepared successfully."
      );
    } catch (err: any) {
      logger.error("[AUDIT] Presigned Upload URL Generation Failed", {
        event: "R2_PRESIGNED_UPLOAD_URL_GENERATED",
        timestamp: new Date().toISOString(),
        requestId,
        userId: user?.id,
        role: user?.role,
        context: req.body?.context,
        bucket: R2_BUCKET,
        status: "failure",
        error: err?.message || "Failed to generate upload URL",
      });
      sendError(res, "Failed to prepare image upload authorization.", 500);
    }
  }

  /**
   * Finalize an upload after the client has uploaded the file directly to R2:
   * 1. Confirms object existence in R2
   * 2. Validates ownership and context to prevent IDOR
   * 3. Inspects magic bytes and dimensions using Sharp
   * 4. Sanitizes EXIF and optimizes image
   * 5. Persists metadata record in PostgreSQL via Prisma
   */
  static async finalizeUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized. Authentication required.", 401);
        return;
      }

      if (user.role !== "admin" && user.role !== "expert") {
        sendError(res, "Forbidden. Only admins and experts can finalize question media.", 403);
        return;
      }

      const { key, questionId, altText, originalFilename } = req.body;

      if (!key || typeof key !== "string" || !key.startsWith("questions/")) {
        sendError(res, "Invalid or missing storage 'key'.", 400);
        return;
      }

      // Strict IDOR ownership check on storage key
      if (user.role !== "admin") {
        const cleanUserId = user.id.replace(/[^a-zA-Z0-9_-]/g, "");
        if (!key.includes(`u_${cleanUserId}_`)) {
          sendError(res, "Forbidden. You cannot finalize media uploaded by another user.", 403);
          return;
        }
      }

      let question: any = null;
      // If questionId provided, verify existence and permission
      if (questionId) {
        question = await prisma.questions.findUnique({
          where: { id: questionId },
          select: { id: true, created_by: true, status: true },
        });

        if (!question) {
          sendError(res, "Question not found.", 404);
          return;
        }

        if (user.role !== "admin" && question.created_by !== user.id) {
          sendError(res, "Forbidden. You can only attach media to your own questions.", 403);
          return;
        }

        if (user.role !== "admin" && question.status === "approved") {
          sendError(res, "Forbidden. Approved questions cannot have new media attached by experts.", 403);
          return;
        }
      }

      // Check object existence in Cloudflare R2
      const head = await StorageService.headObject(key);
      if (!head.exists) {
        sendError(res, "Object not found in R2 storage. Direct upload may have failed or timed out.", 400);
        return;
      }

      // Verify binary integrity, dimensions and sanitize using Sharp (overwrites R2 with optimized buffer)
      const verified = await StorageService.verifyAndOptimizeImage(key);

      const isApproved = question?.status === "approved";

      // Generate download preview URL (drafts remain private presigned GET URLs)
      const downloadInfo = await StorageService.generateDownloadUrl({
        key,
        isApproved,
        expiresInSeconds: 1800,
      });

      const durablePublicUrl =
        isApproved && StorageService.isDurablePublicUrl(downloadInfo.downloadUrl)
          ? downloadInfo.downloadUrl
          : null;

      // Prevent duplicate question_media records if finalize is retried for the same storage key
      const existingMedia = await prisma.question_media.findFirst({
        where: { storage_key: key },
      });

      const media = existingMedia
        ? await prisma.question_media.update({
            where: { id: existingMedia.id },
            data: {
              question_id: questionId || existingMedia.question_id,
              public_url: durablePublicUrl ?? existingMedia.public_url,
              mime_type: `image/${verified.format}`,
              file_size: BigInt(verified.size),
              width: verified.width,
              height: verified.height,
            },
          })
        : await prisma.question_media.create({
            data: {
              question_id: questionId || null,
              media_type: "image",
              storage_key: key,
              public_url: durablePublicUrl,
              mime_type: `image/${verified.format}`,
              file_size: BigInt(verified.size),
              width: verified.width,
              height: verified.height,
              alt_text: altText || originalFilename || null,
              created_by: user.id,
            },
          });

      sendSuccess(
        res,
        {
          id: media.id,
          storageKey: key,
          url: downloadInfo.downloadUrl,
          publicUrl: durablePublicUrl || downloadInfo.downloadUrl,
          downloadUrl: downloadInfo.downloadUrl,
          width: verified.width,
          height: verified.height,
          fileSize: verified.size,
          mimeType: `image/${verified.format}`,
        },
        "Media successfully verified and registered."
      );
    } catch (err: any) {
      const { statusCode, message } = resolveMediaErrorResponse(
        err,
        "Failed to finalize media upload."
      );
      logger.error("[MediaController.finalizeUpload] Error:", err?.message || err);
      sendError(res, message, statusCode);
    }
  }

  /**
   * Retrieve a signed download URL or view URL for a media asset with strict IDOR and privacy checks
   */
  static async getMediaUrl(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized. Authentication required.", 401);
        return;
      }

      const { id } = req.params;
      const keyQuery = req.query.key as string | undefined;

      let mediaRecord: any = null;

      if (id) {
        mediaRecord = await prisma.question_media.findUnique({
          where: { id },
          include: {
            questions: {
              select: { id: true, status: true, created_by: true },
            },
          },
        });
      } else if (keyQuery && keyQuery.startsWith("questions/")) {
        mediaRecord = await prisma.question_media.findFirst({
          where: { storage_key: keyQuery },
          include: {
            questions: {
              select: { id: true, status: true, created_by: true },
            },
          },
        });
      } else {
        sendError(res, "Missing valid 'id' or 'key' parameter.", 400);
        return;
      }

      if (!mediaRecord) {
        sendError(res, "Media asset not found.", 404);
        return;
      }

      const isApproved = mediaRecord.questions?.status === "approved";

      // If NOT approved (draft, pending_review, rejected), enforce ownership isolation
      if (!isApproved) {
        if (user.role !== "admin" && mediaRecord.created_by !== user.id) {
          sendError(res, "Forbidden. You do not have permission to view private media assets created by another user.", 403);
          return;
        }
      }

      if (isApproved && StorageService.isDurablePublicUrl(mediaRecord.public_url)) {
        sendSuccess(res, {
          url: mediaRecord.public_url,
          downloadUrl: mediaRecord.public_url,
          key: mediaRecord.storage_key,
          expiresIn: 86400,
          isPrivate: false,
        });
        return;
      }

      const downloadInfo = await StorageService.generateDownloadUrl({
        key: mediaRecord.storage_key,
        isApproved,
        expiresInSeconds: 1800,
      });

      sendSuccess(res, {
        url: downloadInfo.downloadUrl,
        downloadUrl: downloadInfo.downloadUrl,
        key: mediaRecord.storage_key,
        expiresIn: downloadInfo.expiresIn,
        isPrivate: !isApproved,
      });
    } catch (err: any) {
      logger.error("[MediaController.getMediaUrl] Error:", err.message || err);
      sendError(res, err.message || "Failed to generate media URL.", 500);
    }
  }

  /**
   * Delete a media asset from R2 and PostgreSQL with safe lifecycle and strict RBAC:
   * 1. Validate ownership and permissions
   * 2. Check for duplicate references
   * 3. Perform database deletion first
   * 4. Delete R2 object only after database commit succeeds
   */
  static async deleteMedia(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        sendError(res, "Unauthorized. Authentication required.", 401);
        return;
      }

      const { id } = req.params;
      if (!id) {
        sendError(res, "Media ID is required.", 400);
        return;
      }

      const media = await prisma.question_media.findUnique({
        where: { id },
        include: {
          questions: {
            select: { id: true, created_by: true, status: true },
          },
        },
      });

      if (!media) {
        sendError(res, "Media asset not found.", 404);
        return;
      }

      // Check RBAC permissions
      if (user.role !== "admin") {
        if (media.created_by !== user.id) {
          sendError(res, "Forbidden. You can only delete media you uploaded.", 403);
          return;
        }
        if (media.questions?.status === "approved") {
          sendError(res, "Forbidden. Media attached to approved questions cannot be deleted by experts.", 403);
          return;
        }
      }

      // Check if other records reference this storage key
      const otherReferences = await prisma.question_media.count({
        where: {
          storage_key: media.storage_key,
          id: { not: media.id },
        },
      });

      // 1. Delete from PostgreSQL via Prisma FIRST
      await prisma.question_media.delete({
        where: { id },
      });

      // 2. ONLY AFTER database commit: delete from R2 if no other records reference it
      if (otherReferences === 0) {
        await StorageService.deleteObjectSafely(media.storage_key);
      }

      sendSuccess(res, { id, key: media.storage_key }, "Media asset deleted successfully.");
    } catch (err: any) {
      logger.error("[MediaController.deleteMedia] Error:", err.message || err);
      sendError(res, err.message || "Failed to delete media asset.", 500);
    }
  }
}
