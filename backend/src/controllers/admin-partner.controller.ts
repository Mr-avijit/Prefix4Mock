// backend/src/controllers/admin-partner.controller.ts
import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import {
  PartnerService,
  PartnerValidationError,
  PartnerNotFoundError,
  PartnerConflictError,
  PartnerLifecycleError,
  PartnerSchemaNotReadyError,
  PartnerForbiddenError,
  PartnerStatus,
} from "../services/partner.service";
import {
  AdminCreatePartnerModeASchema,
  AdminDesignatePartnerModeBSchema,
  findForbiddenOverrideKeys,
} from "../validators/admin-partner.schema";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class AdminPartnerController {
  /**
   * Helper to format domain errors into proper HTTP responses
   */
  private static handleError(res: Response, err: any, defaultMessage: string): void {
    if (err instanceof PartnerValidationError || err instanceof PartnerLifecycleError) {
      sendError(res, err.message, 400);
      return;
    }
    if (err instanceof PartnerForbiddenError) {
      sendError(res, err.message, 403);
      return;
    }
    if (err instanceof PartnerNotFoundError) {
      sendError(res, err.message, 404);
      return;
    }
    if (err instanceof PartnerConflictError) {
      sendError(res, err.message, 409);
      return;
    }
    if (err instanceof PartnerSchemaNotReadyError) {
      res.status(503).json({
        success: false,
        error: err.message,
        code: err.code,
        missingElements: err.missingElements,
      });
      return;
    }

    logger.error(`[AdminPartnerController] ${defaultMessage}:`, err.message || err);
    sendError(res, err.message || defaultMessage, 500);
  }

  /**
   * GET /api/admin/partners/schema-status
   * Inspects database readiness for Partner system (Migration 0063 check)
   */
  static async getSchemaStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const status = await PartnerService.checkSchemaCompatibility(true);
      sendSuccess(res, status, "Partner system schema status retrieved successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to check schema status");
    }
  }

  /**
   * POST /api/admin/partners
   * Dual-mode Partner creation & designation:
   *   - Mode A (`mode: "create_user"`): Creates a new passwordless Partner user + Partner record atomically.
   *   - Mode B (`mode: "link_expert"` or default): Designates an existing verified Expert as a Partner.
   */
  static async createPartner(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminUserId = req.user?.id;
      if (!adminUserId) {
        sendError(res, "Unauthorized admin session", 401);
        return;
      }

      const body = req.body && typeof req.body === "object" ? req.body : {};
      const forbiddenKeys = findForbiddenOverrideKeys(body);
      if (forbiddenKeys.length > 0) {
        sendError(
          res,
          `Client-supplied privilege or status overrides are not permitted (${forbiddenKeys.join(", ")}).`,
          400
        );
        return;
      }

      if (body.mode === "create_user") {
        const parsed = AdminCreatePartnerModeASchema.safeParse(body);
        if (!parsed.success) {
          const msg = parsed.error.issues[0]?.message || "Invalid Mode A partner creation payload.";
          sendError(res, msg, 400);
          return;
        }

        const data = parsed.data;
        const created = await PartnerService.createPartnerUser(adminUserId, {
          mode: "create_user",
          partnerCode: data.partnerCode || "",
          displayName: data.displayName || "",
          firstName: data.firstName,
          lastName: data.lastName,
          contactEmail: data.contactEmail || "",
          contactPhone: data.contactPhone ?? null,
          sharePercentage: Number(data.sharePercentage),
          notes: data.notes ?? null,
        });
        sendSuccess(res, created, "Partner user account and profile created successfully", 201);
        return;
      }

      const parsed = AdminDesignatePartnerModeBSchema.safeParse(body);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || "Invalid Partner designation payload.";
        sendError(res, msg, 400);
        return;
      }

      const data = parsed.data;
      const partner = await PartnerService.designatePartner(adminUserId, {
        mode: "link_expert",
        userId: data.userId || "",
        partnerCode: data.partnerCode || "",
        displayName: data.displayName || "",
        contactEmail: data.contactEmail || "",
        contactPhone: data.contactPhone ?? null,
        sharePercentage: Number(data.sharePercentage),
        bankAccountDetails: data.bankAccountDetails,
        notes: data.notes ?? null,
      });
      sendSuccess(res, partner, "Partner designated successfully", 201);
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to designate partner");
    }
  }

  /**
   * GET /api/admin/partners
   * List partners with pagination and filtering
   */
  static async listPartners(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, search, page, limit, sortBy, sortOrder } = req.query;

      const result = await PartnerService.listPartners({
        status: status as PartnerStatus | undefined,
        search: search as string | undefined,
        page: page ? parseInt(page as string, 10) : 1,
        limit: limit ? parseInt(limit as string, 10) : 20,
        sortBy: sortBy as any,
        sortOrder: sortOrder as any,
      });

      sendSuccess(res, result, "Partners retrieved successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to list partners");
    }
  }

  /**
   * GET /api/admin/partners/eligible-users
   * Search Expert candidates for Mode B Partner designation (strictly constrained to Expert role).
   */
  static async searchEligibleUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { search, role, limit, eligibleOnly } = req.query;
      if (role && typeof role === "string" && role.trim().toLowerCase() !== "expert") {
        sendError(res, "Mode B candidate search is strictly restricted to users with the 'expert' role.", 400);
        return;
      }

      const users = await PartnerService.searchEligibleUsers(
        typeof search === "string" ? search : undefined,
        "expert",
        typeof limit === "string" ? parseInt(limit, 10) : 20,
        { eligibleOnly: eligibleOnly === "true" }
      );
      sendSuccess(res, users, "Eligible experts retrieved successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to search eligible experts");
    }
  }

  /**
   * GET /api/admin/partners/available-coupons
   * Get coupons not yet assigned to any partner
   */
  static async getAvailableCoupons(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { search, limit } = req.query;
      const coupons = await PartnerService.getAvailableCoupons(
        search as string | undefined,
        limit ? parseInt(limit as string, 10) : 20
      );
      sendSuccess(res, coupons, "Available coupons retrieved successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to retrieve available coupons");
    }
  }

  /**
   * GET /api/admin/partners/:id
   * Get Partner details by ID
   */
  static async getPartner(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const partner = await PartnerService.getPartnerById(id);
      sendSuccess(res, partner, "Partner details retrieved successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to retrieve partner details");
    }
  }

  /**
   * PUT /api/admin/partners/:id
   * Update Partner profile details
   */
  static async updatePartnerProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminUserId = req.user?.id;
      if (!adminUserId) {
        sendError(res, "Unauthorized admin session", 401);
        return;
      }

      const { id } = req.params;
      const { displayName, contactEmail, contactPhone, bankAccountDetails, notes } = req.body;

      const updated = await PartnerService.updatePartnerProfile(adminUserId, id, {
        displayName,
        contactEmail,
        contactPhone,
        bankAccountDetails,
        notes,
      });

      sendSuccess(res, updated, "Partner profile updated successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to update partner profile");
    }
  }

  /**
   * PATCH /api/admin/partners/:id/status
   * Update Partner lifecycle status
   */
  static async updatePartnerStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminUserId = req.user?.id;
      if (!adminUserId) {
        sendError(res, "Unauthorized admin session", 401);
        return;
      }

      const { id } = req.params;
      const { status, reason } = req.body;

      if (!status) {
        sendError(res, "Missing required field: status", 400);
        return;
      }

      const updated = await PartnerService.updatePartnerStatus(
        adminUserId,
        id,
        status as PartnerStatus,
        reason
      );

      sendSuccess(res, updated, `Partner status transitioned to '${status}' successfully`);
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to update partner status");
    }
  }

  /**
   * PATCH /api/admin/partners/:id/share-percentage
   * Update Partner commission share percentage
   */
  static async updatePartnerSharePercentage(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      const adminUserId = req.user?.id;
      if (!adminUserId) {
        sendError(res, "Unauthorized admin session", 401);
        return;
      }

      const { id } = req.params;
      const { sharePercentage, reason } = req.body;

      if (sharePercentage === undefined) {
        sendError(res, "Missing required field: sharePercentage", 400);
        return;
      }

      const updated = await PartnerService.updatePartnerSharePercentage(
        adminUserId,
        id,
        Number(sharePercentage),
        reason
      );

      sendSuccess(res, updated, "Partner share percentage updated successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to update share percentage");
    }
  }

  /**
   * GET /api/admin/partners/:id/coupons
   * Get coupons assigned to Partner
   */
  static async getPartnerCoupons(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const coupons = await PartnerService.getPartnerCoupons(id);
      sendSuccess(res, coupons, "Partner coupons retrieved successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to retrieve partner coupons");
    }
  }

  /**
   * POST /api/admin/partners/:id/coupons
   * Assign an existing coupon to a Partner
   */
  static async assignCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminUserId = req.user?.id;
      if (!adminUserId) {
        sendError(res, "Unauthorized admin session", 401);
        return;
      }

      const { id } = req.params;
      const { couponId } = req.body;

      if (!couponId) {
        sendError(res, "Missing required field: couponId", 400);
        return;
      }

      const assignment = await PartnerService.assignCouponToPartner(adminUserId, id, couponId);
      sendSuccess(res, assignment, "Coupon assigned to partner successfully", 201);
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to assign coupon to partner");
    }
  }

  /**
   * DELETE /api/admin/partners/:id/coupons/:couponId
   * Unassign a coupon from a Partner
   */
  static async unassignCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminUserId = req.user?.id;
      if (!adminUserId) {
        sendError(res, "Unauthorized admin session", 401);
        return;
      }

      const { id, couponId } = req.params;
      const { reason } = req.body || {};

      const result = await PartnerService.unassignCouponFromPartner(
        adminUserId,
        id,
        couponId,
        reason
      );

      sendSuccess(res, result, "Coupon unassigned from partner successfully");
    } catch (err: any) {
      AdminPartnerController.handleError(res, err, "Failed to unassign coupon from partner");
    }
  }
}
