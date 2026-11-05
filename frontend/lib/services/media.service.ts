import imageCompression from "browser-image-compression";
import { apiClient } from "../api-client";

export type MediaContext = "statement" | "option" | "explanation" | "general";

export interface UploadProgressInfo {
  stage: "compressing" | "requesting" | "uploading" | "finalizing" | "done" | "error";
  progressPercent: number;
  originalSize?: number;
  compressedSize?: number;
  message?: string;
}

export interface UploadedMediaResult {
  id: string;
  storageKey: string;
  url: string;
  width?: number;
  height?: number;
  fileSize: number;
  mimeType?: string;
}

/**
 * Format bytes into human-readable MB / KB
 */
export function formatBytes(bytes: number, decimals: number = 1): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Production-ready Question Panel image upload:
 * 1. Client-side compression via browser-image-compression (max 1 MB, max 2000px)
 * 2. Requests presigned upload URL from Express backend
 * 3. Uploads directly to Cloudflare R2 bucket
 * 4. Backend finalizes, verifies with Sharp, and persists metadata in Prisma
 * 5. Returns validated media ID and URL
 */
export async function uploadQuestionImage(
  file: File,
  context: MediaContext = "general",
  onProgress?: (info: UploadProgressInfo) => void,
  questionId?: string
): Promise<UploadedMediaResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Only valid image files (JPG, PNG, WebP, GIF) are accepted.");
  }

  const originalSize = file.size;

  // 1. Client-side compression
  onProgress?.({
    stage: "compressing",
    progressPercent: 15,
    originalSize,
    message: "Compressing image...",
  });

  let uploadFile: File = file;
  try {
    const compressionOptions = {
      maxSizeMB: 1,
      maxWidthOrHeight: 2000,
      useWebWorker: true,
      fileType: file.type,
      initialQuality: 0.85,
    };
    uploadFile = await imageCompression(file, compressionOptions);
  } catch (compErr) {
    uploadFile = file;
  }

  const compressedSize = uploadFile.size;

  // 2. Request upload authorization
  onProgress?.({
    stage: "requesting",
    progressPercent: 35,
    originalSize,
    compressedSize,
    message: "Preparing image upload...",
  });

  const requestRes = await apiClient.post<{
    uploadUrl: string;
    key: string;
    storageKey: string;
    expiresIn: number;
  }>("/api/media/request-upload", {
    context,
    filename: file.name,
    mimeType: uploadFile.type || file.type || "image/png",
    fileSize: compressedSize,
  });

  const { uploadUrl, storageKey } = requestRes;
  if (!uploadUrl || !storageKey) {
    throw new Error("Failed to prepare upload authorization. Please retry.");
  }

  // 3. Direct client-side PUT upload to object storage
  onProgress?.({
    stage: "uploading",
    progressPercent: 65,
    originalSize,
    compressedSize,
    message: "Uploading image...",
  });

  const r2Res = await fetch(uploadUrl, {
    method: "PUT",
    body: uploadFile,
    headers: {
      "Content-Type": uploadFile.type || file.type || "image/png",
    },
  });

  if (!r2Res.ok) {
    throw new Error("Image upload failed. Please check your connection and retry.");
  }

  // 4. Backend validation and metadata finalization
  onProgress?.({
    stage: "finalizing",
    progressPercent: 85,
    originalSize,
    compressedSize,
    message: "Verifying image...",
  });

  const finalizeRes = await apiClient.post<UploadedMediaResult>("/api/media/finalize", {
    key: storageKey,
    context,
    questionId: questionId || undefined,
    originalFilename: file.name,
  });

  onProgress?.({
    stage: "done",
    progressPercent: 100,
    originalSize,
    compressedSize,
    message: "Image uploaded successfully.",
  });

  return {
    id: finalizeRes.id,
    storageKey: finalizeRes.storageKey || storageKey,
    url: finalizeRes.url || (finalizeRes as any).downloadUrl || (finalizeRes as any).publicUrl,
    width: finalizeRes.width,
    height: finalizeRes.height,
    fileSize: finalizeRes.fileSize || compressedSize,
    mimeType: finalizeRes.mimeType,
  };
}

