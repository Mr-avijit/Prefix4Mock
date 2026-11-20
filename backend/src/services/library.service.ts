// backend/src/services/library.service.ts
import { prisma } from "../config/prisma";
import { StorageService } from "./storage.service";
import { WalletService } from "./wallet.service";
import { logger } from "../utils/logger";
import {
  library_resource_type_enum,
  library_audience_type_enum,
  library_download_policy_enum,
  library_access_type_enum,
  library_status_enum,
  Prisma,
} from "@prisma/client";
import {
  parsePlanLibraryAccess,
  PlanLibraryAccess,
} from "../validators/admin-subscription.schema";

export interface PlanLibraryEntitlementResult {
  isEntitled: boolean;
  reason?: string;
  matchedRule?:
    | "free"
    | "all_premium"
    | "exam"
    | "exam_category"
    | "subject"
    | "topic"
    | "resource"
    | "legacy_fallback";
}

export interface RequestLibraryUploadParams {
  userId: string;
  role: string;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  category?: string;
}

export interface CreateLibraryResourceInput {
  title: string;
  description?: string | null;
  resource_type: library_resource_type_enum;
  audience_type: library_audience_type_enum;
  file_key: string;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  file_extension: string;
  download_policy?: library_download_policy_enum;
  access_type?: library_access_type_enum;
  school_id?: string | null;
  class_id?: string | null;
  subject_id?: string | null;
  topic_id?: string | null;
  target_academic_year?: string | null;
  status?: library_status_enum;
  scheduled_at?: string | null;
  expires_at?: string | null;
  tags?: string[];
  exam_ids?: string[];
  target_user_ids?: string[];
  notes?: string | null;
}

export interface UpdateLibraryResourceInput {
  title?: string;
  description?: string | null;
  resource_type?: library_resource_type_enum;
  audience_type?: library_audience_type_enum;
  download_policy?: library_download_policy_enum;
  access_type?: library_access_type_enum;
  school_id?: string | null;
  class_id?: string | null;
  subject_id?: string | null;
  topic_id?: string | null;
  target_academic_year?: string | null;
  status?: library_status_enum;
  scheduled_at?: string | null;
  expires_at?: string | null;
  tags?: string[];
  exam_ids?: string[];
  target_user_ids?: string[];
  // If replacing file:
  file_key?: string;
  file_name?: string;
  file_size_bytes?: number;
  mime_type?: string;
  file_extension?: string;
}

export interface ExpertLibraryPolicy {
  default_mode: "free_only" | "free_and_premium" | "admin_controlled";
  allow_expert_uploads: boolean;
  require_moderation_for_free: boolean;
  require_moderation_for_premium: boolean;
  school_scoped_only: boolean;
}

export const DEFAULT_EXPERT_LIBRARY_POLICY: ExpertLibraryPolicy = {
  default_mode: "free_only", // Mode A: Free Only by default
  allow_expert_uploads: true,
  require_moderation_for_free: false,
  require_moderation_for_premium: true,
  school_scoped_only: true,
};

export class LibraryService {
  /**
   * 1. Request presigned upload authorization for Cloudflare R2
   */
  static async requestUploadUrl(params: RequestLibraryUploadParams) {
    const { userId, role, filename, mimeType, fileSizeBytes, category = "documents" } = params;

    // Validate role permissions
    if (role !== "admin" && role !== "expert") {
      throw new Error("FORBIDDEN: Only administrators and verified experts can upload educational resources.");
    }

    // Validate file against educational library rules
    const validation = StorageService.validateLibraryFile(mimeType, filename, fileSizeBytes);
    if (!validation.valid) {
      throw new Error(validation.error || "INVALID_FILE: Unsupported educational file format or size.");
    }

    // Generate secure, structured R2 storage key
    const storageKey = StorageService.generateLibraryStorageKey(category, validation.ext, userId);

    // Generate presigned PUT URL directly to R2 bucket
    const presigned = await StorageService.generateUploadUrl({
      key: storageKey,
      contentType: mimeType,
      fileSize: fileSizeBytes,
      expiresInSeconds: 600, // 10 minutes
    });

    logger.info("[AUDIT] Library Presigned Upload URL Generated", {
      event: "LIBRARY_UPLOAD_URL_GENERATED",
      userId,
      role,
      objectKey: storageKey,
      mimeType,
      fileSizeBytes,
      status: "success",
    });

    return {
      uploadUrl: presigned.uploadUrl,
      key: storageKey,
      storageKey,
      expiresIn: presigned.expiresIn,
      file_name: filename,
      mime_type: mimeType,
      file_extension: validation.cleanExt,
    };
  }

  /**
   * 2. Finalize & create library resource with audience, exam associations and assignments
   */
  static async createResource(userId: string, role: string, data: CreateLibraryResourceInput) {
    if (role !== "admin" && role !== "expert") {
      throw new Error("FORBIDDEN: Only administrators and verified experts can create resources.");
    }

    // Expert school-scoping & policy verification:
    let targetSchoolId = data.school_id || null;
    let initialStatus: library_status_enum = data.status || "published";
    let resourceTags: string[] = Array.isArray(data.tags) ? [...data.tags] : [];

    if (role === "expert") {
      const policy = await this.getExpertPolicy();

      // 1. Upload permission check
      if (!policy.allow_expert_uploads) {
        throw new Error("FORBIDDEN: Expert educational resource uploads are currently disabled by platform policy.");
      }

      // 2. Mode enforcement: Free Only vs Free + Premium vs Admin Controlled
      if (policy.default_mode === "free_only" && data.access_type === "subscription_protected") {
        throw new Error("FORBIDDEN: Experts have Free-Only permissions. You cannot create Premium / Subscription-Protected resources.");
      }

      // 3. Moderation check
      const requiresModeration =
        policy.default_mode === "admin_controlled" ||
        (data.access_type === "subscription_protected" && policy.require_moderation_for_premium) ||
        (data.access_type === "free" && policy.require_moderation_for_free);

      if (requiresModeration) {
        initialStatus = "draft"; // Force draft until reviewed and approved by Admin
        if (!resourceTags.includes("moderation:pending_review")) {
          resourceTags.push("moderation:pending_review");
        }
      }

      // 4. School-scoped isolation check
      if (policy.school_scoped_only) {
        if (data.audience_type === "all") {
          data.audience_type = "student"; // Default to student audience for school teachers
        }
      }
    }

    return await prisma.$transaction(async (tx) => {
      // 1. Create master resource record
      const resource = await tx.library_resources.create({
        data: {
          title: data.title.trim(),
          description: data.description?.trim() || null,
          resource_type: data.resource_type,
          audience_type: data.audience_type,
          file_key: data.file_key,
          file_name: data.file_name,
          file_size_bytes: BigInt(data.file_size_bytes || 0),
          mime_type: data.mime_type,
          file_extension: data.file_extension.replace(/^\./, "").toLowerCase(),
          download_policy: data.download_policy || "download_allowed",
          access_type: data.access_type || "free",
          school_id: targetSchoolId,
          class_id: data.class_id || null,
          subject_id: data.subject_id || null,
          topic_id: data.topic_id || null,
          target_academic_year: data.target_academic_year || null,
          status: initialStatus,
          published_at: initialStatus === "draft" ? null : new Date(),
          scheduled_at: data.scheduled_at ? new Date(data.scheduled_at) : null,
          expires_at: data.expires_at ? new Date(data.expires_at) : null,
          version: 1,
          created_by: userId,
          owner_role: role,
          tags: resourceTags,
        },
      });

      // 2. Associate with Exams if audience is aspirant or multi-exam targeting is provided
      if (data.exam_ids && data.exam_ids.length > 0) {
        const examEntries = data.exam_ids.map((examId) => ({
          resource_id: resource.id,
          exam_id: examId,
        }));
        await tx.library_resource_exams.createMany({
          data: examEntries,
          skipDuplicates: true,
        });
      }

      // 3. Create user-specific assignments if targeted to specific users
      if (data.target_user_ids && data.target_user_ids.length > 0) {
        const assignmentEntries = data.target_user_ids.map((targetUid) => ({
          resource_id: resource.id,
          user_id: targetUid,
          assigned_by: userId,
          notes: data.notes || null,
        }));
        await tx.library_assignments.createMany({
          data: assignmentEntries,
          skipDuplicates: true,
        });
      }

      logger.info("[AUDIT] Library Resource Created", {
        event: "LIBRARY_RESOURCE_CREATED",
        resourceId: resource.id,
        title: resource.title,
        userId,
        role,
        audience: resource.audience_type,
      });

      return {
        ...resource,
        file_size_bytes: Number(resource.file_size_bytes),
      };
    });
  }

  /**
   * 3. Update existing resource metadata or replace file
   */
  static async updateResource(userId: string, role: string, resourceId: string, data: UpdateLibraryResourceInput) {
    const existing = await prisma.library_resources.findUnique({
      where: { id: resourceId },
    });

    if (!existing) {
      throw new Error("NOT_FOUND: The requested educational resource does not exist.");
    }

    // Role ownership guard: experts can only edit their own authored resources
    if (role !== "admin" && (role !== "expert" || existing.created_by !== userId)) {
      throw new Error("FORBIDDEN: You do not have permission to edit this resource.");
    }

    const isReplacingFile = Boolean(data.file_key && data.file_key !== existing.file_key);

    if (role === "expert") {
      const policy = await this.getExpertPolicy();
      if (policy.default_mode === "free_only" && data.access_type === "subscription_protected") {
        throw new Error("FORBIDDEN: Experts have Free-Only permissions. You cannot set resource access to Premium.");
      }

      // Check if moderation is required
      const targetAccessType = data.access_type || existing.access_type;
      const requiresModeration =
        policy.default_mode === "admin_controlled" ||
        (targetAccessType === "subscription_protected" && policy.require_moderation_for_premium) ||
        (targetAccessType === "free" && policy.require_moderation_for_free);

      // Experts cannot directly self-publish draft resources if moderation is required
      if (data.status === "published" && requiresModeration && existing.status !== "published") {
        data.status = "draft";
        let tags = Array.isArray(data.tags || existing.tags) ? [...(data.tags || (existing.tags as string[]))] : [];
        if (!tags.includes("moderation:pending_review")) {
          tags.push("moderation:pending_review");
        }
        data.tags = tags;
      }

      // If replacing file on an already published resource, it must require re-review
      if (existing.status === "published" && isReplacingFile) {
        data.status = "draft";
        let tags = Array.isArray(data.tags || existing.tags) ? [...(data.tags || (existing.tags as string[]))] : [];
        tags = tags.filter((t) => t !== "moderation:approved");
        if (!tags.includes("moderation:pending_review")) {
          tags.push("moderation:pending_review");
        }
        data.tags = tags;
      }
    }

    return await prisma.$transaction(async (tx) => {
      const updateData: Prisma.library_resourcesUpdateInput = {
        updated_at: new Date(),
      };

      if (data.title !== undefined) updateData.title = data.title.trim();
      if (data.description !== undefined) updateData.description = data.description?.trim() || null;
      if (data.resource_type !== undefined) updateData.resource_type = data.resource_type;
      if (data.audience_type !== undefined) updateData.audience_type = data.audience_type;
      if (data.download_policy !== undefined) updateData.download_policy = data.download_policy;
      if (data.access_type !== undefined) updateData.access_type = data.access_type;
      if (data.school_id !== undefined) updateData.schools = data.school_id ? { connect: { id: data.school_id } } : { disconnect: true };
      if (data.class_id !== undefined) updateData.classes = data.class_id ? { connect: { id: data.class_id } } : { disconnect: true };
      if (data.subject_id !== undefined) updateData.subjects = data.subject_id ? { connect: { id: data.subject_id } } : { disconnect: true };
      if (data.topic_id !== undefined) updateData.topics = data.topic_id ? { connect: { id: data.topic_id } } : { disconnect: true };
      if (data.target_academic_year !== undefined) updateData.target_academic_year = data.target_academic_year || null;
      if (data.status !== undefined) {
        updateData.status = data.status;
        if (data.status === "published" && !existing.published_at) {
          updateData.published_at = new Date();
        }
      }
      if (data.scheduled_at !== undefined) updateData.scheduled_at = data.scheduled_at ? new Date(data.scheduled_at) : null;
      if (data.expires_at !== undefined) updateData.expires_at = data.expires_at ? new Date(data.expires_at) : null;
      if (data.tags !== undefined) updateData.tags = data.tags;

      // File replacement logic
      if (isReplacingFile && data.file_key && data.file_name && data.mime_type && data.file_extension) {
        updateData.file_key = data.file_key;
        updateData.file_name = data.file_name;
        updateData.file_size_bytes = BigInt(data.file_size_bytes || 0);
        updateData.mime_type = data.mime_type;
        updateData.file_extension = data.file_extension.replace(/^\./, "").toLowerCase();
        updateData.version = existing.version + 1; // Increment version
      }

      const updated = await tx.library_resources.update({
        where: { id: resourceId },
        data: updateData,
      });

      // Update exam associations if specified
      if (data.exam_ids !== undefined) {
        await tx.library_resource_exams.deleteMany({ where: { resource_id: resourceId } });
        if (data.exam_ids.length > 0) {
          await tx.library_resource_exams.createMany({
            data: data.exam_ids.map((examId) => ({
              resource_id: resourceId,
              exam_id: examId,
            })),
            skipDuplicates: true,
          });
        }
      }

      // Update user assignments if specified
      if (data.target_user_ids !== undefined) {
        await tx.library_assignments.deleteMany({ where: { resource_id: resourceId } });
        if (data.target_user_ids.length > 0) {
          await tx.library_assignments.createMany({
            data: data.target_user_ids.map((uid) => ({
              resource_id: resourceId,
              user_id: uid,
              assigned_by: userId,
            })),
            skipDuplicates: true,
          });
        }
      }

      return {
        ...updated,
        file_size_bytes: Number(updated.file_size_bytes),
      };
    });
  }

  /**
   * 4. Delete / Archive library resource
   */
  static async deleteResource(userId: string, role: string, resourceId: string) {
    const existing = await prisma.library_resources.findUnique({
      where: { id: resourceId },
    });

    if (!existing) {
      throw new Error("NOT_FOUND: Resource does not exist.");
    }

    if (role !== "admin" && (role !== "expert" || existing.created_by !== userId)) {
      throw new Error("FORBIDDEN: You do not have permission to delete this resource.");
    }

    // Safety constraint: Experts cannot hard delete published resources
    if (role === "expert" && existing.status === "published") {
      throw new Error("FORBIDDEN: Experts cannot delete published resources. Contact an administrator to unpublish or archive.");
    }

    // Delete database records (cascade removes exams, assignments, bookmarks, logs)
    await prisma.library_resources.delete({
      where: { id: resourceId },
    });

    // Clean up R2 storage object asynchronously (fails safe)
    StorageService.deleteObject(existing.file_key).catch((err) => {
      logger.warn("[LibraryService.deleteResource] Failed to remove R2 object:", {
        fileKey: existing.file_key,
        error: err.message,
      });
    });

    return { success: true, message: "Resource removed successfully." };
  }

  /**
   * 4b. Submit draft or rejected resource for Admin moderation review
   */
  static async submitForModeration(userId: string, role: string, resourceId: string) {
    const existing = await prisma.library_resources.findUnique({
      where: { id: resourceId },
    });

    if (!existing) {
      throw new Error("NOT_FOUND: Educational resource does not exist.");
    }

    if (role !== "admin" && (role !== "expert" || existing.created_by !== userId)) {
      throw new Error("FORBIDDEN: You do not have permission to submit this resource for review.");
    }

    if (!existing.title || !existing.title.trim()) {
      throw new Error("VALIDATION_FAILED: Title is required to submit resource for review.");
    }
    if (!existing.file_key || !existing.file_name) {
      throw new Error("VALIDATION_FAILED: A valid uploaded file is required before submitting for review.");
    }
    if (!existing.resource_type) {
      throw new Error("VALIDATION_FAILED: Resource type is required before submitting for review.");
    }

    if (role === "expert") {
      const policy = await this.getExpertPolicy();
      if (!policy.allow_expert_uploads) {
        throw new Error("FORBIDDEN: Expert educational resource uploads are currently disabled by platform policy.");
      }
      if (policy.default_mode === "free_only" && existing.access_type === "subscription_protected") {
        throw new Error("FORBIDDEN: Experts have Free-Only permissions. You cannot submit Premium resources.");
      }
    }

    // Clean previous moderation status tags and attach pending review
    let currentTags: string[] = Array.isArray(existing.tags) ? (existing.tags as string[]) : [];
    currentTags = currentTags.filter((t) => !t.startsWith("moderation:"));
    currentTags.push("moderation:pending_review");

    const updated = await prisma.library_resources.update({
      where: { id: resourceId },
      data: {
        status: "draft",
        tags: currentTags,
        updated_at: new Date(),
      },
    });

    logger.info("[AUDIT] Library Resource Submitted For Review", {
      event: "LIBRARY_RESOURCE_SUBMITTED_FOR_REVIEW",
      resourceId,
      userId,
      role,
      title: updated.title,
    });

    return {
      ...updated,
      file_size_bytes: Number(updated.file_size_bytes),
      moderation_status: "pending_review",
      rejection_reason: null,
    };
  }

  /**
   * 5. Admin Catalog Query (Full master controls, search, filter, pagination)
   */
  static async getAdminResources(params: {
    search?: string;
    resource_type?: string;
    audience_type?: string;
    status?: string;
    access_type?: string;
    download_policy?: string;
    school_id?: string;
    class_id?: string;
    subject_id?: string;
    exam_id?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.library_resourcesWhereInput = {};

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { file_name: { contains: q, mode: "insensitive" } },
      ];
    }

    if (params.resource_type && params.resource_type !== "all") {
      where.resource_type = params.resource_type as library_resource_type_enum;
    }
    if (params.audience_type && params.audience_type !== "all") {
      where.audience_type = params.audience_type as library_audience_type_enum;
    }
    if (params.status && params.status !== "all") {
      where.status = params.status as library_status_enum;
    }
    if (params.access_type && params.access_type !== "all") {
      where.access_type = params.access_type as library_access_type_enum;
    }
    if (params.download_policy && params.download_policy !== "all") {
      where.download_policy = params.download_policy as library_download_policy_enum;
    }
    if (params.school_id) where.school_id = params.school_id;
    if (params.class_id) where.class_id = params.class_id;
    if (params.subject_id) where.subject_id = params.subject_id;
    if (params.exam_id) {
      where.library_resource_exams = {
        some: { exam_id: params.exam_id },
      };
    }

    const orderBy: Prisma.library_resourcesOrderByWithRelationInput = {};
    const sortField = params.sortBy || "created_at";
    const sortOrder = params.sortOrder || "desc";
    (orderBy as any)[sortField] = sortOrder;

    const [total, items] = await Promise.all([
      prisma.library_resources.count({ where }),
      prisma.library_resources.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          schools: { select: { id: true, name: true } },
          classes: { select: { id: true, name: true, code: true } },
          subjects: { select: { id: true, name: true, code: true } },
          topics: { select: { id: true, name: true } },
          library_resource_exams: {
            include: { exams: { select: { id: true, name: true, code: true } } },
          },
          _count: {
            select: {
              library_bookmarks: true,
              library_assignments: true,
            },
          },
        },
      }),
    ]);

    return {
      items: items.map((r) => ({
        ...r,
        file_size_bytes: Number(r.file_size_bytes),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 6. Expert Catalog Query (School-scoped & author-scoped teacher resources)
   */
  static async getExpertResources(expertUserId: string, params: {
    search?: string;
    resource_type?: string;
    access_type?: string;
    class_id?: string;
    subject_id?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    // Expert isolation: only show resources created by this expert or associated with their approved school
    const where: Prisma.library_resourcesWhereInput = {
      created_by: expertUserId,
    };

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ];
    }
    if (params.resource_type && params.resource_type !== "all") {
      where.resource_type = params.resource_type as library_resource_type_enum;
    }
    if (params.access_type && params.access_type !== "all") {
      where.access_type = params.access_type as library_access_type_enum;
    }
    if (params.class_id) where.class_id = params.class_id;
    if (params.subject_id) where.subject_id = params.subject_id;
    if (params.status && params.status !== "all") {
      where.status = params.status as library_status_enum;
    }

    const [total, items] = await Promise.all([
      prisma.library_resources.count({ where }),
      prisma.library_resources.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: "desc" },
        include: {
          classes: { select: { id: true, name: true, code: true } },
          subjects: { select: { id: true, name: true, code: true } },
          topics: { select: { id: true, name: true } },
          schools: { select: { id: true, name: true } },
          library_resource_exams: {
            include: { exams: { select: { id: true, name: true, code: true } } },
          },
          _count: { select: { library_bookmarks: true } },
        },
      }),
    ]);

    return {
      items: items.map((r) => {
        const tags: string[] = Array.isArray(r.tags) ? (r.tags as string[]) : [];
        let moderationStatus: "draft" | "pending_review" | "approved" | "rejected" = "draft";
        let rejectionReason: string | null = null;

        if (r.status === "published" || tags.includes("moderation:approved")) {
          moderationStatus = "approved";
        } else if (tags.includes("moderation:pending_review")) {
          moderationStatus = "pending_review";
        } else {
          const rejTag = tags.find((t) => t.startsWith("moderation:rejected:"));
          if (rejTag) {
            moderationStatus = "rejected";
            rejectionReason = rejTag.replace("moderation:rejected:", "");
          } else if (r.status === "draft") {
            moderationStatus = "draft";
          }
        }

        return {
          ...r,
          file_size_bytes: Number(r.file_size_bytes),
          moderation_status: moderationStatus,
          rejection_reason: rejectionReason,
          exams: r.library_resource_exams?.map((e: any) => e.exams) || [],
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 6b. Expert Analytics, Monthly Quota & Creator Hub Overview
   */
  static async getExpertAnalytics(expertUserId: string) {
    const resources = await prisma.library_resources.findMany({
      where: { created_by: expertUserId },
      select: {
        id: true,
        status: true,
        access_type: true,
        download_count: true,
        view_count: true,
        tags: true,
      },
    });

    let publishedCount = 0;
    let inReviewCount = 0;
    let draftsCount = 0;
    let rejectedCount = 0;
    let freeCount = 0;
    let premiumCount = 0;
    let totalViews = 0;
    let totalDownloads = 0;

    for (const r of resources) {
      totalViews += r.view_count || 0;
      totalDownloads += r.download_count || 0;
      if (r.access_type === "free") freeCount++;
      if (r.access_type === "subscription_protected") premiumCount++;

      const tags = Array.isArray(r.tags) ? (r.tags as string[]) : [];
      const isPending = tags.includes("moderation:pending_review");
      const isRejected = tags.some((t) => t.startsWith("moderation:rejected:"));

      if (r.status === "published") {
        publishedCount++;
      } else if (isPending) {
        inReviewCount++;
      } else if (isRejected) {
        rejectedCount++;
      } else {
        draftsCount++;
      }
    }

    const quotaProgress = await WalletService.getExpertMonthlyQuotaProgress(expertUserId);
    const financialPolicy = await WalletService.getFinancialPolicy();
    const expertPolicy = await this.getExpertPolicy();

    let walletData = {
      available_paise: 0n,
      pending_paise: 0n,
      locked_paise: 0n,
      currency: "INR",
    };
    try {
      const wallet = await WalletService.getOrCreateWallet(expertUserId, "expert");
      walletData = {
        available_paise: wallet.available_balance_paise,
        pending_paise: wallet.pending_balance_paise,
        locked_paise: wallet.locked_balance_paise,
        currency: wallet.currency,
      };
    } catch (e: any) {
      logger.warn("[LibraryService.getExpertAnalytics] Could not fetch wallet:", e.message);
    }

    return {
      counts: {
        total: resources.length,
        published: publishedCount,
        in_review: inReviewCount,
        drafts: draftsCount,
        rejected: rejectedCount,
        free: freeCount,
        premium: premiumCount,
        total_views: totalViews,
        total_downloads: totalDownloads,
      },
      quota: {
        month: quotaProgress.month,
        free_published: quotaProgress.freeResourcesPublished,
        free_quota_target: quotaProgress.freeQuotaTarget,
        is_free_quota_met: quotaProgress.isFreeQuotaMet,
        premium_published: quotaProgress.premiumResourcesPublished,
        premium_quota_target: quotaProgress.premiumQuotaTarget,
        is_premium_quota_met: quotaProgress.isPremiumQuotaMet,
        rewards_earned_count: quotaProgress.rewardsEarnedCount,
        reward_count_cap: quotaProgress.rewardCountCap,
        earnings_paise: Number(quotaProgress.earningsPaise),
        max_earnings_paise: Number(quotaProgress.maxEarningsPaise),
        is_eligible_for_rewards: quotaProgress.isEligibleForRewards,
        fixed_reward_per_premium_paise: financialPolicy.fixed_reward_per_premium_paise,
        reward_hold_period_days: financialPolicy.reward_hold_period_days,
        is_reward_system_active: financialPolicy.is_reward_system_active,
        require_free_quota_for_rewards: financialPolicy.require_free_quota_for_rewards !== false,
      },
      policy: {
        allow_expert_uploads: expertPolicy.allow_expert_uploads,
        default_mode: expertPolicy.default_mode,
        require_moderation_for_free: expertPolicy.require_moderation_for_free,
        require_moderation_for_premium: expertPolicy.require_moderation_for_premium,
        school_scoped_only: expertPolicy.school_scoped_only,
      },
      wallet: {
        available_paise: Number(walletData.available_paise),
        pending_paise: Number(walletData.pending_paise),
        locked_paise: Number(walletData.locked_paise),
        currency: walletData.currency,
      },
    };
  }

  /**
   * 7. Student Catalog Query (Personalized by School, Class, Subject & Direct Assignments)
   */
  static async getStudentResources(studentUserId: string, params: {
    search?: string;
    subject_id?: string;
    resource_type?: string;
    access_type?: string;
    category_tab?: "all" | "school" | "notes" | "pyq" | "assigned" | "bookmarked";
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    // Fetch student's verified profile
    const studentProfile = await prisma.student_profiles.findUnique({
      where: { user_id: studentUserId },
      select: { school_id: true, class_id: true },
    });

    const studentSchoolId = studentProfile?.school_id || null;
    const studentClassId = studentProfile?.class_id || null;

    // Build audience eligibility filter
    const audienceConditions: Prisma.library_resourcesWhereInput[] = [
      { audience_type: "all" },
    ];

    if (studentSchoolId) {
      audienceConditions.push({
        audience_type: "student",
        school_id: studentSchoolId,
        OR: [
          { class_id: null },
          ...(studentClassId ? [{ class_id: studentClassId }] : []),
        ],
      });
    }

    // Public student resources from Prefix4Mock master curriculum
    audienceConditions.push({
      audience_type: "student",
      school_id: null,
      OR: [
        { class_id: null },
        ...(studentClassId ? [{ class_id: studentClassId }] : []),
      ],
    });

    // Directly assigned resources to this student
    audienceConditions.push({
      library_assignments: {
        some: { user_id: studentUserId },
      },
    });

    const where: Prisma.library_resourcesWhereInput = {
      status: "published",
      OR: audienceConditions,
    };

    // Tab-specific filters
    if (params.category_tab === "school" && studentSchoolId) {
      where.school_id = studentSchoolId;
    } else if (params.category_tab === "notes") {
      where.resource_type = { in: ["notes", "revision_notes", "short_notes", "mind_map"] };
    } else if (params.category_tab === "pyq") {
      where.resource_type = { in: ["previous_year_question", "question_paper", "practice_worksheet"] };
    } else if (params.category_tab === "assigned") {
      where.library_assignments = { some: { user_id: studentUserId } };
    } else if (params.category_tab === "bookmarked") {
      where.library_bookmarks = { some: { user_id: studentUserId } };
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.AND = [
        {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            { file_name: { contains: q, mode: "insensitive" } },
          ],
        },
      ];
    }

    if (params.subject_id) where.subject_id = params.subject_id;
    if (params.resource_type && params.resource_type !== "all") {
      where.resource_type = params.resource_type as library_resource_type_enum;
    }
    if (params.access_type && params.access_type !== "all") {
      where.access_type = params.access_type as library_access_type_enum;
    }

    const [total, items, userBookmarks] = await Promise.all([
      prisma.library_resources.count({ where }),
      prisma.library_resources.findMany({
        where,
        skip,
        take: limit,
        orderBy: { published_at: "desc" },
        include: {
          schools: { select: { id: true, name: true } },
          classes: { select: { id: true, name: true } },
          subjects: { select: { id: true, name: true } },
          topics: { select: { id: true, name: true } },
          _count: { select: { library_bookmarks: true } },
        },
      }),
      prisma.library_bookmarks.findMany({
        where: { user_id: studentUserId },
        select: { resource_id: true },
      }),
    ]);

    const bookmarkedSet = new Set(userBookmarks.map((b) => b.resource_id));

    return {
      items: items.map((r) => ({
        ...r,
        file_size_bytes: Number(r.file_size_bytes),
        is_bookmarked: bookmarkedSet.has(r.id),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 8. Aspirant Catalog Query (Competitive Exam Taxonomy & PYQs)
   */
  static async getAspirantResources(aspirantUserId: string, params: {
    search?: string;
    exam_id?: string;
    exam_category_id?: string;
    subject_id?: string;
    topic_id?: string;
    resource_type?: string;
    access_type?: string;
    download_policy?: string;
    target_year?: number | string;
    category_tab?: "all" | "pyq" | "notes" | "formula" | "solutions" | "assigned" | "bookmarked" | "recent";
    sort?: "recent" | "popular" | "downloads" | "title";
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    // Fetch aspirant's target exams
    const targetExams = await prisma.aspirant_target_exams.findMany({
      where: { aspirant_profiles: { user_id: aspirantUserId } },
      select: { exam_id: true },
    });
    const targetExamIds = targetExams.map((e) => e.exam_id);

    const audienceConditions: Prisma.library_resourcesWhereInput[] = [
      { audience_type: "all" },
      { audience_type: "aspirant" },
      { library_assignments: { some: { user_id: aspirantUserId } } },
    ];

    const where: Prisma.library_resourcesWhereInput = {
      status: "published",
      OR: audienceConditions,
    };

    // Exam targeting filter
    if (params.exam_id) {
      where.library_resource_exams = {
        some: { exam_id: params.exam_id },
      };
    } else if (params.exam_category_id) {
      where.library_resource_exams = {
        some: { exam_category_id: params.exam_category_id },
      };
    } else if (targetExamIds.length > 0 && !params.category_tab) {
      // Prioritize aspirant's target exams if no specific exam selected
      where.OR = [
        { audience_type: "all" },
        { library_resource_exams: { some: { exam_id: { in: targetExamIds } } } },
        { library_assignments: { some: { user_id: aspirantUserId } } },
      ];
    }

    // Category Tabs
    if (params.category_tab === "pyq") {
      where.resource_type = { in: ["previous_year_question", "question_paper", "solution"] };
    } else if (params.category_tab === "notes") {
      where.resource_type = { in: ["notes", "revision_notes", "short_notes", "study_material", "exam_prep_guide"] };
    } else if (params.category_tab === "formula") {
      where.resource_type = { in: ["formula_sheet", "mind_map"] };
    } else if (params.category_tab === "solutions") {
      where.resource_type = { in: ["solution", "answer_sheet"] };
    } else if (params.category_tab === "assigned") {
      where.library_assignments = { some: { user_id: aspirantUserId } };
    } else if (params.category_tab === "bookmarked") {
      where.library_bookmarks = { some: { user_id: aspirantUserId } };
    } else if (params.category_tab === "recent") {
      const recentLogs = await prisma.library_access_logs.findMany({
        where: { user_id: aspirantUserId },
        orderBy: { created_at: "desc" },
        take: 50,
        select: { resource_id: true },
      });
      const recentIds = [...new Set(recentLogs.map((l) => l.resource_id))];
      if (recentIds.length > 0) {
        where.id = { in: recentIds };
      } else {
        where.id = { in: ["00000000-0000-0000-0000-000000000000"] };
      }
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.AND = [
        {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            { file_name: { contains: q, mode: "insensitive" } },
          ],
        },
      ];
    }

    if (params.subject_id) where.subject_id = params.subject_id;
    if (params.topic_id) where.topic_id = params.topic_id;
    if (params.resource_type && params.resource_type !== "all") {
      where.resource_type = params.resource_type as library_resource_type_enum;
    }
    if (params.access_type && params.access_type !== "all") {
      where.access_type = params.access_type as library_access_type_enum;
    }
    if (params.download_policy && params.download_policy !== "all") {
      where.download_policy = params.download_policy as library_download_policy_enum;
    }
    if (params.target_year) {
      const yr = Number(params.target_year);
      where.OR = [
        { target_academic_year: String(params.target_year) },
        { library_resource_exams: { some: { target_year: isNaN(yr) ? undefined : yr } } },
      ];
    }

    // Dynamic sorting
    let orderBy: Prisma.library_resourcesOrderByWithRelationInput = { published_at: "desc" };
    if (params.sort === "popular") {
      orderBy = { view_count: "desc" };
    } else if (params.sort === "downloads") {
      orderBy = { download_count: "desc" };
    } else if (params.sort === "title") {
      orderBy = { title: "asc" };
    }

    const [total, items, userBookmarks] = await Promise.all([
      prisma.library_resources.count({ where }),
      prisma.library_resources.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          subjects: { select: { id: true, name: true } },
          topics: { select: { id: true, name: true } },
          library_resource_exams: {
            include: { exams: { select: { id: true, name: true, code: true } } },
          },
          _count: { select: { library_bookmarks: true } },
        },
      }),
      prisma.library_bookmarks.findMany({
        where: { user_id: aspirantUserId },
        select: { resource_id: true },
      }),
    ]);

    const bookmarkedSet = new Set(userBookmarks.map((b) => b.resource_id));

    return {
      items: items.map((r) => ({
        ...r,
        file_size_bytes: Number(r.file_size_bytes),
        is_bookmarked: bookmarkedSet.has(r.id),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 8.1 Aspirant Library Summary & Dynamic Taxonomy Discovery
   */
  static async getAspirantSummary(aspirantUserId: string) {
    const baseWhere: Prisma.library_resourcesWhereInput = {
      status: "published",
      OR: [
        { audience_type: "all" },
        { audience_type: "aspirant" },
        { library_assignments: { some: { user_id: aspirantUserId } } },
      ],
    };

    const [total, pyqsCount, notesCount, formulaCount, bookmarkedCount] = await Promise.all([
      prisma.library_resources.count({ where: baseWhere }),
      prisma.library_resources.count({
        where: {
          ...baseWhere,
          resource_type: { in: ["previous_year_question", "question_paper", "solution"] },
        },
      }),
      prisma.library_resources.count({
        where: {
          ...baseWhere,
          resource_type: { in: ["notes", "revision_notes", "short_notes", "study_material", "exam_prep_guide"] },
        },
      }),
      prisma.library_resources.count({
        where: {
          ...baseWhere,
          resource_type: { in: ["formula_sheet", "mind_map"] },
        },
      }),
      prisma.library_bookmarks.count({
        where: { user_id: aspirantUserId },
      }),
    ]);

    // Active competitive exams with real published resource count
    const activeExams = await prisma.exams.findMany({
      where: { status: "active" },
      select: {
        id: true,
        name: true,
        code: true,
        exam_type: true,
        _count: {
          select: {
            library_resource_exams: {
              where: {
                library_resources: {
                  status: "published",
                  OR: [
                    { audience_type: "all" },
                    { audience_type: "aspirant" },
                  ],
                },
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    });

    // Subjects with published aspirant resources
    const activeSubjects = await prisma.subjects.findMany({
      where: {
        library_resources: {
          some: {
            status: "published",
            OR: [
              { audience_type: "all" },
              { audience_type: "aspirant" },
            ],
          },
        },
      },
      select: {
        id: true,
        name: true,
        code: true,
        _count: {
          select: {
            library_resources: {
              where: {
                status: "published",
                OR: [
                  { audience_type: "all" },
                  { audience_type: "aspirant" },
                ],
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    });

    // Top 4 recently published resources
    const recentResources = await prisma.library_resources.findMany({
      where: baseWhere,
      take: 4,
      orderBy: { published_at: "desc" },
      include: {
        subjects: { select: { id: true, name: true } },
        library_resource_exams: {
          include: { exams: { select: { id: true, name: true, code: true } } },
        },
      },
    });

    // Target exams for the current aspirant
    const targetExams = await prisma.aspirant_target_exams.findMany({
      where: { aspirant_profiles: { user_id: aspirantUserId } },
      include: {
        exams: { select: { id: true, name: true, code: true } },
      },
    });

    return {
      stats: {
        total_resources: total,
        pyqs_count: pyqsCount,
        notes_count: notesCount,
        formula_count: formulaCount,
        bookmarked_count: bookmarkedCount,
      },
      exams: activeExams.map((e) => ({
        id: e.id,
        name: e.name,
        code: e.code,
        exam_type: e.exam_type,
        resource_count: e._count.library_resource_exams,
      })),
      subjects: activeSubjects.map((s) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        resource_count: s._count.library_resources,
      })),
      target_exams: targetExams.map((te) => te.exams),
      recent_resources: recentResources.map((r) => ({
        id: r.id,
        title: r.title,
        resource_type: r.resource_type,
        access_type: r.access_type,
        download_policy: r.download_policy,
        file_extension: r.file_extension,
        file_size_bytes: Number(r.file_size_bytes),
        published_at: r.published_at,
        subject_name: r.subjects?.name || null,
        exams: r.library_resource_exams.map((re) => re.exams.name),
      })),
    };
  }

  /**
   * 8.15 Authoritative Plan-to-Library Entitlement Evaluation
   */
  static checkPlanLibraryEntitlement(
    plan: {
      name?: string;
      visibility_type?: string | null;
      permissions?: any;
    },
    resource: {
      id: string;
      access_type: string;
      audience_type: string;
      subject_id?: string | null;
      topic_id?: string | null;
      library_resource_exams?: Array<{
        exam_id: string;
        exam_category_id?: string | null;
      }>;
    }
  ): PlanLibraryEntitlementResult {
    // 1. Free resources are universally accessible
    if (resource.access_type === "free") {
      return { isEntitled: true, matchedRule: "free" };
    }

    // 2. Role / Audience Alignment Guard
    const planRole = (plan.visibility_type || "").toLowerCase();
    if (resource.audience_type === "student" && planRole !== "student" && planRole !== "both") {
      return {
        isEntitled: false,
        reason: "SUBSCRIPTION_ROLE_MISMATCH: A Student subscription plan is required to unlock this student resource.",
      };
    }
    if (resource.audience_type === "aspirant" && planRole !== "aspirant" && planRole !== "both") {
      return {
        isEntitled: false,
        reason: "SUBSCRIPTION_ROLE_MISMATCH: An Aspirant subscription plan is required to unlock this competitive exam resource.",
      };
    }

    // 3. Extract and parse library_access configuration from plan permissions
    const permissions = plan.permissions && typeof plan.permissions === "object" ? plan.permissions : {};
    const libraryAccess = parsePlanLibraryAccess(permissions);

    // Backward compatibility: If no library_access configured on active plan, default to all_premium
    if (!libraryAccess) {
      return { isEntitled: true, matchedRule: "legacy_fallback" };
    }

    // Explicit None: Plan does not include premium library resources
    if (libraryAccess.access_type === "none") {
      return {
        isEntitled: false,
        reason: "SUBSCRIPTION_CONTENT_NOT_INCLUDED: Your subscription plan does not include access to Premium Smart Library resources.",
      };
    }

    // All Premium: Plan unlocks all premium content matching its role/audience
    if (libraryAccess.access_type === "all_premium") {
      return { isEntitled: true, matchedRule: "all_premium" };
    }

    // Selected Content: Check if resource matches any of the configured taxonomy or resource IDs
    if (libraryAccess.access_type === "selected") {
      // a. Direct Resource ID match
      if (libraryAccess.resource_ids && libraryAccess.resource_ids.includes(resource.id)) {
        return { isEntitled: true, matchedRule: "resource" };
      }

      // b. Subject ID match
      if (resource.subject_id && libraryAccess.subject_ids && libraryAccess.subject_ids.includes(resource.subject_id)) {
        return { isEntitled: true, matchedRule: "subject" };
      }

      // c. Topic ID match
      if (resource.topic_id && libraryAccess.topic_ids && libraryAccess.topic_ids.includes(resource.topic_id)) {
        return { isEntitled: true, matchedRule: "topic" };
      }

      // d. Competitive Exam ID & Exam Category ID matches
      if (resource.library_resource_exams && resource.library_resource_exams.length > 0) {
        if (libraryAccess.exam_ids && libraryAccess.exam_ids.length > 0) {
          const hasExamMatch = resource.library_resource_exams.some((re) =>
            libraryAccess.exam_ids!.includes(re.exam_id)
          );
          if (hasExamMatch) {
            return { isEntitled: true, matchedRule: "exam" };
          }
        }

        if (libraryAccess.exam_category_ids && libraryAccess.exam_category_ids.length > 0) {
          const hasCategoryMatch = resource.library_resource_exams.some(
            (re) => re.exam_category_id && libraryAccess.exam_category_ids!.includes(re.exam_category_id)
          );
          if (hasCategoryMatch) {
            return { isEntitled: true, matchedRule: "exam_category" };
          }
        }
      }

      return {
        isEntitled: false,
        reason:
          "SUBSCRIPTION_CONTENT_NOT_INCLUDED: Your active subscription does not include access to this specific premium resource. Please upgrade to a plan that includes this content.",
      };
    }

    return { isEntitled: true, matchedRule: "legacy_fallback" };
  }

  /**
   * 8.2 Comprehensive Resource Detail & Entitlement Authorization
   */
  static async getResourceDetails(userId: string, role: string, resourceId: string) {
    const resource = await prisma.library_resources.findUnique({
      where: { id: resourceId },
      include: {
        subjects: { select: { id: true, name: true, code: true } },
        topics: { select: { id: true, name: true } },
        library_resource_exams: {
          include: {
            exams: { select: { id: true, name: true, code: true } },
            exam_categories: { select: { id: true, name: true, code: true } },
          },
        },
        _count: { select: { library_bookmarks: true } },
        library_bookmarks: { where: { user_id: userId } },
      },
    });

    if (!resource) {
      throw new Error("NOT_FOUND: Library resource not found.");
    }

    // Visibility guard: draft/pending/rejected are strictly visible only to Admin or the creator Expert
    if (resource.status !== "published") {
      if (role !== "admin" && resource.created_by !== userId) {
        throw new Error("FORBIDDEN: You do not have permission to view unpublished resource details.");
      }
    }

    // Cross-role audience isolation guard:
    if (role === "student" && resource.audience_type === "aspirant") {
      throw new Error("ROLE_ISOLATION: This resource is intended for competitive examination aspirants.");
    }
    if (role === "aspirant" && resource.audience_type === "student") {
      throw new Error("ROLE_ISOLATION: This resource is intended for school curriculum students.");
    }

    // Server-authoritative subscription entitlement verification
    let isEntitled = true;
    let activePlanName: string | null = null;
    if (resource.access_type === "subscription_protected") {
      const activeSubs = await prisma.user_subscriptions.findMany({
        where: {
          user_id: userId,
          status: { in: ["active", "grace_period", "cancel_at_period_end"] as any },
          starts_at: { lte: new Date() },
          ends_at: { gte: new Date() },
        },
        include: {
          subscription_plans: true,
        },
        orderBy: { ends_at: "desc" },
      });

      if (!activeSubs || activeSubs.length === 0) {
        isEntitled = false;
      } else {
        let hasEntitledPlan = false;
        for (const sub of activeSubs) {
          const check = LibraryService.checkPlanLibraryEntitlement(sub.subscription_plans, resource);
          if (check.isEntitled) {
            hasEntitledPlan = true;
            activePlanName = sub.subscription_plans.name;
            break;
          }
        }
        isEntitled = hasEntitledPlan;
      }
    }

    // Parse tags to extract exam stage and language safely, filtering out internal moderation notes
    const rawTags = Array.isArray(resource.tags) ? (resource.tags as string[]) : [];
    const safeTags = rawTags.filter((t) => typeof t === "string" && !t.startsWith("moderation:"));
    const stageTag = safeTags.find((t) => t.startsWith("stage:"))?.replace("stage:", "");
    const langTag = safeTags.find((t) => t.startsWith("language:"))?.replace("language:", "");

    return {
      id: resource.id,
      title: resource.title,
      description: resource.description,
      resource_type: resource.resource_type,
      audience_type: resource.audience_type,
      access_type: resource.access_type,
      download_policy: resource.download_policy,
      file_name: resource.file_name,
      file_extension: resource.file_extension,
      file_size_bytes: Number(resource.file_size_bytes),
      mime_type: resource.mime_type,
      target_academic_year: resource.target_academic_year,
      published_at: resource.published_at,
      view_count: resource.view_count,
      download_count: resource.download_count,
      subject: resource.subjects ? { id: resource.subjects.id, name: resource.subjects.name } : null,
      topic: resource.topics ? { id: resource.topics.id, name: resource.topics.name } : null,
      exams: resource.library_resource_exams.map((re) => ({
        id: re.exams.id,
        name: re.exams.name,
        code: re.exams.code,
        target_year: re.target_year,
        category: re.exam_categories ? { id: re.exam_categories.id, name: re.exam_categories.name } : null,
      })),
      stage: stageTag || null,
      language: langTag || null,
      tags: safeTags,
      is_bookmarked: Boolean(resource.library_bookmarks?.length),
      bookmarks_count: resource._count.library_bookmarks,
      is_entitled: isEntitled,
      active_plan_name: activePlanName,
    };
  }

  /**
   * 9. Server-Authoritative Access & Presigned URL Delivery (Preview vs Download)
   */
  static async getResourceAccess(params: {
    userId: string;
    role: string;
    resourceId: string;
    mode: "preview" | "download";
    ipAddress?: string;
    userAgent?: string;
  }) {
    const { userId, role, resourceId, mode, ipAddress, userAgent } = params;

    const resource = await prisma.library_resources.findUnique({
      where: { id: resourceId },
      include: {
        library_assignments: { where: { user_id: userId } },
        library_resource_exams: true,
      },
    });

    if (!resource) {
      throw new Error("NOT_FOUND: The requested resource does not exist.");
    }

    // Admins always have access
    const isAdmin = role === "admin";
    const isOwner = resource.created_by === userId;
    const isAssigned = resource.library_assignments.length > 0;

    if (!isAdmin && !isOwner) {
      // 1. Publication status check
      if (resource.status !== "published") {
        throw new Error("UNAVAILABLE: This educational resource is not currently published.");
      }

      // 2. Expiration check
      if (resource.expires_at && new Date() > new Date(resource.expires_at)) {
        throw new Error("EXPIRED: This resource has expired and is no longer accessible.");
      }

      // 3. Subscription Entitlement Check
      if (resource.access_type === "subscription_protected" && !isAssigned) {
        // Query user's active subscriptions
        const activeSubs = await prisma.user_subscriptions.findMany({
          where: {
            user_id: userId,
            status: { in: ["active", "grace_period", "cancel_at_period_end"] as any },
            starts_at: { lte: new Date() },
            ends_at: { gte: new Date() },
          },
          include: {
            subscription_plans: true,
          },
          orderBy: { ends_at: "desc" },
        });

        if (!activeSubs || activeSubs.length === 0) {
          throw new Error("SUBSCRIPTION_REQUIRED: A paid subscription is required to access this premium resource.");
        }

        let accessGranted = false;
        let lastFailureReason =
          "SUBSCRIPTION_CONTENT_NOT_INCLUDED: Your active subscription does not include access to this specific premium resource.";

        for (const sub of activeSubs) {
          const check = LibraryService.checkPlanLibraryEntitlement(sub.subscription_plans, resource);
          if (check.isEntitled) {
            accessGranted = true;
            break;
          } else if (check.reason) {
            lastFailureReason = check.reason;
          }
        }

        if (!accessGranted) {
          throw new Error(lastFailureReason);
        }
      }

      // 4. Download Policy Check (if user requested direct download)
      if (mode === "download") {
        if (resource.download_policy === "download_disabled") {
          throw new Error("DOWNLOAD_DISABLED: Downloading is disabled for this resource by institutional policy.");
        }

        if (resource.download_policy === "preview_only") {
          throw new Error("PREVIEW_ONLY: This document is viewable in-app only; file downloads are restricted.");
        }

        if (resource.download_policy === "subscription_required" && !isAssigned) {
          const activeSub = await prisma.user_subscriptions.findFirst({
            where: {
              user_id: userId,
              status: { in: ["active", "grace_period", "cancel_at_period_end"] as any },
              starts_at: { lte: new Date() },
              ends_at: { gte: new Date() },
            },
          });
          if (!activeSub) {
            throw new Error("SUBSCRIPTION_REQUIRED: Direct file download requires an active subscription entitlement.");
          }
        }
      }
    }

    // 5. Generate secure presigned R2 access URL
    const isAttachment = mode === "download";
    const presigned = await StorageService.generateLibraryAccessUrl({
      key: resource.file_key,
      filename: resource.file_name,
      asAttachment: isAttachment,
      expiresInSeconds: 900, // 15 minutes
    });

    // 6. Record Access Audit Log & Increment Counts Asynchronously
    prisma.$transaction([
      prisma.library_access_logs.create({
        data: {
          resource_id: resource.id,
          user_id: userId,
          action: mode,
          ip_address: ipAddress || null,
          user_agent: userAgent || null,
        },
      }),
      prisma.library_resources.update({
        where: { id: resource.id },
        data: {
          view_count: mode === "preview" ? { increment: 1 } : undefined,
          download_count: mode === "download" ? { increment: 1 } : undefined,
        },
      }),
    ]).catch((err) => {
      logger.warn("[LibraryService.getResourceAccess] Failed to record access log:", err.message);
    });

    return {
      accessUrl: presigned.accessUrl,
      expiresIn: presigned.expiresIn,
      fileName: resource.file_name,
      mimeType: resource.mime_type,
      fileExtension: resource.file_extension,
      mode,
      title: resource.title,
    };
  }

  /**
   * 10. Bookmark Toggle
   */
  static async toggleBookmark(userId: string, resourceId: string): Promise<{ bookmarked: boolean }> {
    const existing = await prisma.library_bookmarks.findUnique({
      where: {
        resource_id_user_id: {
          resource_id: resourceId,
          user_id: userId,
        },
      },
    });

    if (existing) {
      await prisma.library_bookmarks.delete({
        where: { id: existing.id },
      });
      return { bookmarked: false };
    } else {
      await prisma.library_bookmarks.create({
        data: {
          resource_id: resourceId,
          user_id: userId,
        },
      });
      return { bookmarked: true };
    }
  }

  /**
   * 11. Expert Library Policy Management
   */
  private static cachedExpertPolicy: ExpertLibraryPolicy | null = null;

  static async getExpertPolicy(): Promise<ExpertLibraryPolicy> {
    if (this.cachedExpertPolicy) {
      return { ...this.cachedExpertPolicy };
    }
    try {
      const record = await prisma.system_settings.findUnique({
        where: { key: "expert_library_policy" },
      });
      if (!record || !record.value || typeof record.value !== "object") {
        return { ...DEFAULT_EXPERT_LIBRARY_POLICY };
      }
      this.cachedExpertPolicy = {
        ...DEFAULT_EXPERT_LIBRARY_POLICY,
        ...(record.value as unknown as ExpertLibraryPolicy),
      };
      return { ...this.cachedExpertPolicy };
    } catch {
      return this.cachedExpertPolicy ? { ...this.cachedExpertPolicy } : { ...DEFAULT_EXPERT_LIBRARY_POLICY };
    }
  }

  static async updateExpertPolicy(userId: string, policy: Partial<ExpertLibraryPolicy>): Promise<ExpertLibraryPolicy> {
    const current = await this.getExpertPolicy();
    const updatedPolicy: ExpertLibraryPolicy = {
      ...current,
      ...policy,
    };
    this.cachedExpertPolicy = updatedPolicy;

    try {
      await prisma.system_settings.upsert({
        where: { key: "expert_library_policy" },
        create: {
          key: "expert_library_policy",
          value: updatedPolicy as any,
          is_public: false,
          updated_by: userId,
          updated_at: new Date(),
        },
        update: {
          value: updatedPolicy as any,
          updated_by: userId,
          updated_at: new Date(),
        },
      });
    } catch (e: any) {
      logger.warn("[LibraryService.updateExpertPolicy] Database persistence fallback:", e.message);
    }

    logger.info("[AUDIT] Expert Library Policy Updated", {
      event: "EXPERT_LIBRARY_POLICY_UPDATED",
      updatedBy: userId,
      policy: updatedPolicy,
    });

    return updatedPolicy;
  }

  /**
   * 12. Expert Moderation Queue
   */
  static async getModerationQueue(params: { page?: number; limit?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.library_resourcesWhereInput = {
      owner_role: "expert",
      status: "draft",
    };

    const [total, items] = await Promise.all([
      prisma.library_resources.count({ where }),
      prisma.library_resources.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: "desc" },
        include: {
          users: { select: { id: true, email: true } },
          schools: { select: { id: true, name: true } },
          classes: { select: { id: true, name: true, code: true } },
          subjects: { select: { id: true, name: true, code: true } },
          topics: { select: { id: true, name: true } },
          library_resource_exams: {
            include: { exams: { select: { id: true, name: true, code: true } } },
          },
        },
      }),
    ]);

    return {
      items: items.map((r) => ({
        ...r,
        file_size_bytes: Number(r.file_size_bytes),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 13. Approve Moderation Resource
   */
  static async approveModeration(
    adminId: string,
    resourceId: string,
    overrides?: { access_type?: string; download_policy?: string }
  ) {
    const existing = await prisma.library_resources.findUnique({
      where: { id: resourceId },
    });

    if (!existing) {
      throw new Error("NOT_FOUND: Educational resource does not exist.");
    }

    const updateData: Prisma.library_resourcesUpdateInput = {
      status: "published",
      published_at: new Date(),
      updated_at: new Date(),
    };

    if (overrides?.access_type) {
      updateData.access_type = overrides.access_type as library_access_type_enum;
    }
    if (overrides?.download_policy) {
      updateData.download_policy = overrides.download_policy as library_download_policy_enum;
    }

    // Clean tags
    let currentTags: string[] = Array.isArray(existing.tags) ? (existing.tags as string[]) : [];
    currentTags = currentTags.filter((t) => !t.startsWith("moderation:"));
    currentTags.push("moderation:approved");
    updateData.tags = currentTags;

    const approved = await prisma.library_resources.update({
      where: { id: resourceId },
      data: updateData,
    });

    logger.info("[AUDIT] Library Resource Approved by Admin", {
      event: "LIBRARY_RESOURCE_APPROVED",
      resourceId,
      adminId,
      access_type: approved.access_type,
    });

    return {
      ...approved,
      file_size_bytes: Number(approved.file_size_bytes),
    };
  }

  /**
   * 14. Reject Moderation Resource
   */
  static async rejectModeration(adminId: string, resourceId: string, reason: string) {
    const existing = await prisma.library_resources.findUnique({
      where: { id: resourceId },
    });

    if (!existing) {
      throw new Error("NOT_FOUND: Educational resource does not exist.");
    }

    let currentTags: string[] = Array.isArray(existing.tags) ? (existing.tags as string[]) : [];
    currentTags = currentTags.filter((t) => !t.startsWith("moderation:"));
    currentTags.push(`moderation:rejected:${(reason || "Needs revision").substring(0, 100)}`);

    const rejected = await prisma.library_resources.update({
      where: { id: resourceId },
      data: {
        status: "draft",
        tags: currentTags,
        updated_at: new Date(),
      },
    });

    logger.info("[AUDIT] Library Resource Rejected by Admin", {
      event: "LIBRARY_RESOURCE_REJECTED",
      resourceId,
      adminId,
      reason,
    });

    return {
      ...rejected,
      file_size_bytes: Number(rejected.file_size_bytes),
      rejection_reason: reason,
    };
  }

  /**
   * 15. Admin Master Analytics
   */
  static async getAdminAnalytics() {
    const [
      totalResources,
      publishedCount,
      draftCount,
      premiumCount,
      freeCount,
      expertCount,
      pendingReviewCount,
      downloadsSum,
      viewsSum,
      recentUploads,
    ] = await Promise.all([
      prisma.library_resources.count(),
      prisma.library_resources.count({ where: { status: "published" } }),
      prisma.library_resources.count({ where: { status: "draft" } }),
      prisma.library_resources.count({ where: { access_type: "subscription_protected" } }),
      prisma.library_resources.count({ where: { access_type: "free" } }),
      prisma.library_resources.count({ where: { owner_role: "expert" } }),
      prisma.library_resources.count({ where: { owner_role: "expert", status: "draft" } }),
      prisma.library_resources.aggregate({ _sum: { download_count: true } }),
      prisma.library_resources.aggregate({ _sum: { view_count: true } }),
      prisma.library_resources.findMany({
        take: 5,
        orderBy: { created_at: "desc" },
        select: {
          id: true,
          title: true,
          resource_type: true,
          audience_type: true,
          access_type: true,
          view_count: true,
          download_count: true,
          created_at: true,
        },
      }),
    ]);

    return {
      totalResources,
      publishedCount,
      draftCount,
      premiumCount,
      freeCount,
      expertCount,
      pendingReviewCount,
      totalDownloads: downloadsSum._sum.download_count || 0,
      totalViews: viewsSum._sum.view_count || 0,
      recentUploads,
    };
  }
}
