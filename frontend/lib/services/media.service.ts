import imageCompression from "browser-image-compression";
import { apiClient, refreshAuthSession } from "../api-client";

export type MediaContext = "statement" | "option" | "explanation" | "general";

export interface UploadProgressInfo {
  stage: "compressing" | "uploading" | "finalizing" | "done" | "error";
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

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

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

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `upl_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function sendBinaryUploadXhr(params: {
  url: string;
  file: Blob;
  mimeType: string;
  idempotencyKey: string;
  onProgress: (loaded: number, total: number) => void;
}): Promise<{ status: number; bodyText: string; contentType: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", params.url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Content-Type", params.mimeType);
    xhr.setRequestHeader("X-Upload-Idempotency-Key", params.idempotencyKey);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        params.onProgress(event.loaded, event.total);
      }
    };

    xhr.onload = () => {
      resolve({
        status: xhr.status,
        bodyText: xhr.responseText || "",
        contentType: (xhr.getResponseHeader("content-type") || "").toLowerCase(),
      });
    };

    xhr.onerror = () => {
      reject(new Error("Network error occurred while uploading image. Please retry."));
    };

    xhr.onabort = () => {
      reject(new Error("Image upload was interrupted. Please retry."));
    };

    xhr.ontimeout = () => {
      reject(new Error("Image upload timed out. Please retry."));
    };

    xhr.send(params.file);
  });
}

function parseUploadResponse(response: {
  status: number;
  bodyText: string;
  contentType: string;
}): UploadedMediaResult {
  const trimmed = response.bodyText.trimStart();
  if (response.contentType.includes("text/html") || trimmed.startsWith("<")) {
    throw new Error("Unexpected HTML response received while uploading image (authentication redirect).");
  }

  let parsed: any;
  try {
    parsed = JSON.parse(response.bodyText);
  } catch {
    throw new Error(`Invalid response received from upload endpoint (status ${response.status}).`);
  }

  if (response.status < 200 || response.status >= 300 || parsed?.success === false) {
    const message =
      parsed?.error ||
      parsed?.message ||
      (response.status === 413
        ? "Image exceeds the 5 MB upload size limit."
        : `Upload failed with status ${response.status}.`);
    const err: any = new Error(message);
    err.status = response.status;
    throw err;
  }

  const payload = parsed?.data ?? parsed;
  const url = payload?.url || payload?.downloadUrl || payload?.publicUrl;
  if (!payload?.id || !payload?.storageKey || !url) {
    throw new Error("Server did not return a confirmed media asset record.");
  }

  return {
    id: payload.id,
    storageKey: payload.storageKey,
    url,
    width: payload.width,
    height: payload.height,
    fileSize: payload.fileSize,
    mimeType: payload.mimeType,
  };
}

/**
 * Authenticated Same-Origin Question Image Upload:
 * 1. Validates MIME type and size
 * 2. Compresses client-side via browser-image-compression (max 1 MB, max 2000px)
 * 3. Streams binary payload directly to same-origin `/api/media/upload` via XHR
 *    (avoids Cloudflare R2 browser CORS preflight failures while tracking real progress)
 * 4. Backend validates magic bytes, optimizes with Sharp, uploads to R2, and persists `question_media`
 * 5. Returns durable media ID, storage key, and fresh signed/public URL
 */
export async function uploadQuestionImage(
  file: File,
  context: MediaContext = "general",
  onProgress?: (info: UploadProgressInfo) => void,
  questionId?: string
): Promise<UploadedMediaResult> {
  const initialMime = (file.type || "").toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(initialMime)) {
    throw new Error("Only JPG, PNG, WebP, or GIF image files are accepted.");
  }

  const originalSize = file.size;
  if (originalSize > MAX_RAW_FILE_BYTES) {
    throw new Error("Image file is too large (maximum 15 MB before compression).");
  }

  // 1. Client-side compression (skip GIF animation loss)
  onProgress?.({
    stage: "compressing",
    progressPercent: 12,
    originalSize,
    message: "Preparing image...",
  });

  let uploadFile: Blob = file;
  let uploadMime = initialMime;
  if (initialMime !== "image/gif") {
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 2000,
        useWebWorker: true,
        fileType: initialMime,
        initialQuality: 0.85,
      });
      uploadFile = compressed;
      uploadMime = (compressed.type || initialMime).toLowerCase();
    } catch {
      uploadFile = file;
    }
  }

  const compressedSize = uploadFile.size;
  if (compressedSize > MAX_UPLOAD_BYTES) {
    throw new Error("Compressed image still exceeds the 5 MB server upload limit.");
  }

  // 2. Upload via same-origin authenticated proxy endpoint with idempotency + 401 refresh retry
  const params = new URLSearchParams({
    context,
    filename: file.name || "image.png",
  });
  if (questionId) {
    params.set("questionId", questionId);
  }
  const uploadEndpoint = `/api/media/upload?${params.toString()}`;
  const idempotencyKey = generateIdempotencyKey();

  const attemptUpload = async () => {
    onProgress?.({
      stage: "uploading",
      progressPercent: 25,
      originalSize,
      compressedSize,
      message: "Uploading image...",
    });

    const rawRes = await sendBinaryUploadXhr({
      url: uploadEndpoint,
      file: uploadFile,
      mimeType: uploadMime,
      idempotencyKey,
      onProgress: (loaded, total) => {
        const ratio = Math.min(1, Math.max(0, loaded / total));
        const percent = Math.round(25 + ratio * 65);
        onProgress?.({
          stage: percent >= 89 ? "finalizing" : "uploading",
          progressPercent: percent,
          originalSize,
          compressedSize,
          message: percent >= 89 ? "Verifying & saving image..." : "Uploading image...",
        });
      },
    });

    if (rawRes.status === 401) {
      const refreshed = await refreshAuthSession();
      if (refreshed) {
        onProgress?.({
          stage: "uploading",
          progressPercent: 30,
          originalSize,
          compressedSize,
          message: "Retrying upload...",
        });
        const retryRes = await sendBinaryUploadXhr({
          url: uploadEndpoint,
          file: uploadFile,
          mimeType: uploadMime,
          idempotencyKey,
          onProgress: (loaded, total) => {
            const ratio = Math.min(1, Math.max(0, loaded / total));
            const percent = Math.round(30 + ratio * 60);
            onProgress?.({
              stage: percent >= 89 ? "finalizing" : "uploading",
              progressPercent: percent,
              originalSize,
              compressedSize,
              message: percent >= 89 ? "Verifying & saving image..." : "Uploading image...",
            });
          },
        });
        return parseUploadResponse(retryRes);
      }
    }

    onProgress?.({
      stage: "finalizing",
      progressPercent: 94,
      originalSize,
      compressedSize,
      message: "Verifying image...",
    });

    return parseUploadResponse(rawRes);
  };

  try {
    const result = await attemptUpload();

    onProgress?.({
      stage: "done",
      progressPercent: 100,
      originalSize,
      compressedSize: result.fileSize || compressedSize,
      message: "Image uploaded successfully.",
    });

    return result;
  } catch (err: any) {
    onProgress?.({
      stage: "error",
      progressPercent: 0,
      originalSize,
      compressedSize,
      message: err?.message || "Image upload failed.",
    });
    throw err;
  }
}

/**
 * Fetches a fresh signed/public URL from the backend for a durable media record ID.
 */
export async function refreshMediaUrl(mediaId: string): Promise<string> {
  if (!mediaId) {
    throw new Error("Media ID is required to refresh URL.");
  }
  const data = await apiClient.get<{ url?: string; downloadUrl?: string }>(
    `/api/media/${encodeURIComponent(mediaId)}/url`,
    { cache: "no-store" }
  );
  const url = data?.url || data?.downloadUrl;
  if (!url) {
    throw new Error("Backend did not return a valid media URL.");
  }
  return url;
}
