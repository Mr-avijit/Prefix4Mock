import { requestAnnouncementUpload } from "../actions/announcements";

export class AnnouncementStorageService {
  /**
   * Upload an announcement attachment directly to Cloudflare R2 using a backend-presigned PUT URL.
   * Enforces backend authorization and returns object metadata for database attachment.
   */
  static async uploadFileToR2(
    file: File,
    category: string = "attachments",
    onProgress?: (percent: number) => void
  ): Promise<{
    file_path: string;
    file_name: string;
    file_size: number;
    file_type: string;
  }> {
    onProgress?.(15);

    // 1. Request presigned upload authorization from backend
    const presigned = await requestAnnouncementUpload({
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      fileSizeBytes: file.size,
      category,
    });

    onProgress?.(45);

    // 2. Perform direct PUT upload to Cloudflare R2
    const uploadRes = await fetch(presigned.uploadUrl, {
      method: "PUT",
      body: file,
      headers: {
        "Content-Type": file.type || presigned.mime_type,
      },
    });

    if (!uploadRes.ok) {
      throw new Error(`Cloudflare R2 storage upload failed with status ${uploadRes.status}.`);
    }

    onProgress?.(100);

    return {
      file_path: presigned.key,
      file_name: presigned.file_name,
      file_size: presigned.file_size_bytes,
      file_type: presigned.mime_type,
    };
  }
}
