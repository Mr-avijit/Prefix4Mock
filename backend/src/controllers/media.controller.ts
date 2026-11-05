import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { StorageService, MediaContext } from "../services/storage.service";
import { r2Client, R2_BUCKET } from "../config/r2";
import { prisma } from "../config/prisma";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import crypto from "crypto";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export class MediaController {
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

      // Save to question_media
      const media = await prisma.question_media.create({
        data: {
          question_id: questionId || null,
          media_type: "image",
          storage_key: key,
          public_url: isApproved ? downloadInfo.downloadUrl : null,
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
          publicUrl: downloadInfo.downloadUrl,
          downloadUrl: downloadInfo.downloadUrl,
          width: verified.width,
          height: verified.height,
          fileSize: verified.size,
          mimeType: `image/${verified.format}`,
        },
        "Media successfully verified and registered."
      );
    } catch (err: any) {
      logger.error("[MediaController.finalizeUpload] Error:", err.message || err);
      sendError(res, err.message || "Failed to finalize media upload.", 500);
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
