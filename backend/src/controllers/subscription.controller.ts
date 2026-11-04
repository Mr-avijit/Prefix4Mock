import { Response } from "express";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { prisma } from "../config/prisma";
import { SubscriptionService } from "../services/subscription.service";
import { CouponService } from "../services/coupon.service";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class SubscriptionController {
  /**
   * GET /api/subscription/details
   */
  static async getSubscriptionDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const roleData = await prisma.user_roles.findFirst({
        where: { user_id: req.user.id },
        include: { roles: true },
      });

      const userRole = roleData?.roles?.code || "student";
      const settings = await SubscriptionService.getSettings();

      const plansData = await prisma.subscription_plans.findMany({
        where: { is_archived: false },
        include: { subscription_plan_durations: true },
        orderBy: { display_order: "asc" },
      });

      const filteredPlans = (plansData || []).filter((p: any) => {
        if (!p.visible_roles || p.visible_roles.length === 0) return true;
        return p.visible_roles.includes("all") || p.visible_roles.includes(userRole);
      });

      const currentSub = await prisma.user_subscriptions.findFirst({
        where: {
          user_id: req.user.id,
          status: { in: ["active" as any, "grace_period" as any, "renewal_pending" as any] },
        },
        include: { subscription_plans: true },
        orderBy: { created_at: "desc" },
      });

      const pastSubs = await prisma.user_subscriptions.findMany({
        where: { user_id: req.user.id },
        include: { subscription_plans: true },
        orderBy: { created_at: "desc" },
        take: 10,
      });

      const invoices = await prisma.billing_invoices.findMany({
        where: { user_id: req.user.id },
        orderBy: { created_at: "desc" },
        take: 10,
      });

      sendSuccess(res, {
        settings,
        plans: filteredPlans.map((p: any) => ({
          ...p,
          durations: p.subscription_plan_durations || [],
        })),
        currentSubscription: currentSub
          ? {
              ...currentSub,
              plan: currentSub.subscription_plans,
            }
          : null,
        history: pastSubs.map((s) => ({
          ...s,
          plan: s.subscription_plans,
        })),
        invoices: invoices || [],
      });
    } catch (err: any) {
      logger.error("[SubscriptionController.getSubscriptionDetails] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscription details", 500);
    }
  }

  /**
   * GET /api/subscription/eligibility
   */
  static async checkEligibility(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const planId = req.query.planId as string;
      const durationType = req.query.durationType as string;

      if (!planId || !durationType) {
        sendError(res, "planId and durationType are required query parameters", 400);
        return;
      }

      const entitlement = await SubscriptionService.getSubscriptionEntitlement(req.user.id);

      const targetPlan = await prisma.subscription_plans.findUnique({
        where: { id: planId },
        include: { subscription_plan_durations: true },
      });

      if (!targetPlan) {
        sendError(res, "Target plan not found", 404);
        return;
      }

      const durationRec = (targetPlan.subscription_plan_durations || []).find(
        (d: any) => d.duration_type === durationType
      );
      const originalPrice = durationRec
        ? Number(durationRec.discount_price || durationRec.original_price)
        : Number(targetPlan.price || 0);

      sendSuccess(res, {
        eligible: true,
        action: "AVAILABLE",
        reason: "Plan available for purchase",
        currentPlan: entitlement.plan || null,
        targetPlan: {
          ...targetPlan,
          durations: targetPlan.subscription_plan_durations,
        },
        targetDuration: durationType,
        originalPrice,
        credit: 0,
        payableAmount: originalPrice,
        creditApplied: false,
      });
    } catch (err: any) {
      logger.error("[SubscriptionController.checkEligibility] Error:", err.message || err);
      sendError(res, err.message || "Eligibility check failed", 500);
    }
  }

  /**
   * POST /api/subscription/create-checkout
   */
  static async createCheckout(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { planId, durationType, couponCode, autoRenew } = req.body;
      if (!planId) {
        sendError(res, "Plan ID is required", 400);
        return;
      }

      const result = await SubscriptionService.createCheckoutOrder({
        userId: req.user.id,
        planId,
        durationType: durationType || "1m",
        couponCode,
        autoRenew: Boolean(autoRenew),
      });

      sendSuccess(res, result, "Checkout order created");
    } catch (err: any) {
      logger.error("[SubscriptionController.createCheckout] Error:", err.message || err);
      sendError(res, err.message || "Failed to create checkout order", 500);
    }
  }

  /**
   * POST /api/subscription/create-order
   */
  static async createOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { planId, durationType, couponCode, autoRenew } = req.body;
      if (!planId) {
        sendError(res, "Plan ID is required", 400);
        return;
      }

      const result = await SubscriptionService.createCheckoutOrder({
        userId: req.user.id,
        planId,
        durationType: durationType || "1m",
        couponCode,
        autoRenew: Boolean(autoRenew),
      });

      sendSuccess(res, result, "Order created successfully");
    } catch (err: any) {
      logger.error("[SubscriptionController.createOrder] Error:", err.message || err);
      sendError(res, err.message || "Failed to create payment order", 500);
    }
  }

  /**
   * POST /api/subscription/verify-payment
   */
  static async verifyPayment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { orderId, paymentId, signature, razorpaySubscriptionId } = req.body;

      if (!paymentId || !signature) {
        sendError(res, "Missing payment ID or signature verification fields", 400);
        return;
      }

      const result = await SubscriptionService.verifyPayment({
        userId: req.user.id,
        orderId,
        paymentId,
        signature,
        razorpaySubscriptionId,
      });

      sendSuccess(res, result, "Payment verified and subscription activated successfully");
    } catch (err: any) {
      logger.error("[SubscriptionController.verifyPayment] Error:", err.message || err);
      sendError(res, err.message || "Payment verification failed", 500);
    }
  }

  /**
   * POST /api/subscription/validate-coupon
   */
  static async validateCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { code, planId } = req.body;
      if (!code) {
        sendError(res, "Coupon code is required", 400);
        return;
      }

      const validation = await CouponService.validateCoupon(
        code,
        planId || "",
        req.user.id
      );

      sendSuccess(res, validation);
    } catch (err: any) {
      logger.error("[SubscriptionController.validateCoupon] Error:", err.message || err);
      sendError(res, err.message || "Failed to validate coupon", 500);
    }
  }

  /**
   * POST /api/subscription/calculate-proration
   */
  static async calculateProration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { newPlanId } = req.body;
      if (!newPlanId) {
        sendError(res, "newPlanId is required", 400);
        return;
      }

      const proration = await SubscriptionService.calculateProration(req.user.id, newPlanId);
      sendSuccess(res, proration);
    } catch (err: any) {
      logger.error("[SubscriptionController.calculateProration] Error:", err.message || err);
      sendError(res, err.message || "Failed to calculate proration", 500);
    }
  }

  /**
   * POST /api/subscription/cancel-autorenew
   */
  static async cancelAutoRenew(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { subscriptionId } = req.body;
      if (!subscriptionId) {
        sendError(res, "Subscription ID is required", 400);
        return;
      }

      const result = await SubscriptionService.cancelAutoRenew(req.user.id, subscriptionId);
      sendSuccess(res, result, "Auto-renewal cancelled successfully");
    } catch (err: any) {
      logger.error("[SubscriptionController.cancelAutoRenew] Error:", err.message || err);
      sendError(res, err.message || "Failed to cancel auto-renewal", 500);
    }
  }

  /**
   * GET /api/subscription/billing-address
   */
  static async getBillingAddress(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const address = await prisma.billing_addresses.findFirst({
        where: { user_id: req.user.id, is_default: true },
      });

      const profile = await prisma.user_profiles.findFirst({
        where: { user_id: req.user.id },
        select: { display_name: true, first_name: true, last_name: true },
      });

      const userData = await prisma.public_users.findUnique({
        where: { id: req.user.id },
        select: { email: true, phone: true },
      });

      let fullName = profile?.display_name || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || "User";

      sendSuccess(res, {
        address: address || null,
        userInfo: {
          fullName,
          email: userData?.email || req.user.email,
          phone: userData?.phone || null,
        },
      });
    } catch (err: any) {
      logger.error("[SubscriptionController.getBillingAddress] Error:", err.message || err);
      sendError(res, err.message || "Failed to load billing address", 500);
    }
  }

  /**
   * POST /api/subscription/billing-address
   */
  static async saveBillingAddress(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const addressData = req.body;

      const existing = await prisma.billing_addresses.findFirst({
        where: { user_id: req.user.id, is_default: true },
      });

      let address;
      if (existing) {
        address = await prisma.billing_addresses.update({
          where: { id: existing.id },
          data: {
            street: addressData.street,
            locality: addressData.locality,
            district_city: addressData.district_city || addressData.city,
            state: addressData.state,
            pincode: addressData.pincode,
            is_default: true,
            updated_at: new Date(),
          },
        });
      } else {
        address = await prisma.billing_addresses.create({
          data: {
            user_id: req.user.id,
            street: addressData.street,
            locality: addressData.locality,
            district_city: addressData.district_city || addressData.city,
            state: addressData.state,
            pincode: addressData.pincode,
            is_default: true,
          },
        });
      }

      sendSuccess(res, { address }, "Billing address saved");
    } catch (err: any) {
      logger.error("[SubscriptionController.saveBillingAddress] Error:", err.message || err);
      sendError(res, err.message || "Failed to save billing address", 500);
    }
  }

  /**
   * GET /api/subscription/invoices/:id/pdf
   */
  static async generateInvoicePdf(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;

      const invoice = await prisma.billing_invoices.findUnique({
        where: { id },
        include: {
          users: { select: { email: true, phone: true } },
          payments: { select: { gateway_payment_id: true, payment_method: true, amount: true } },
        },
      });

      if (!invoice) {
        sendError(res, "Invoice not found", 404);
        return;
      }

      if (invoice.user_id !== req.user.id && req.user.role !== "admin") {
        sendError(res, "Forbidden", 403);
        return;
      }

      // Generate PDF using pdf-lib
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595.28, 841.89]); // A4
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      const { height } = page.getSize();
      let y = height - 50;

      page.drawText("TAX INVOICE", { x: 50, y, size: 20, font: boldFont, color: rgb(0.1, 0.1, 0.2) });
      page.drawText(`Invoice No: ${invoice.invoice_id || invoice.id.slice(0, 8)}`, { x: 400, y, size: 10, font });
      y -= 25;

      page.drawText(`Date: ${new Date(invoice.created_at).toLocaleDateString()}`, { x: 400, y, size: 10, font });
      y -= 40;

      page.drawText(`Billed To:`, { x: 50, y, size: 12, font: boldFont });
      y -= 15;
      page.drawText(`Email: ${invoice.users?.email || "N/A"}`, { x: 50, y, size: 10, font });
      y -= 15;
      page.drawText(`Phone: ${invoice.users?.phone || "N/A"}`, { x: 50, y, size: 10, font });
      y -= 40;

      page.drawText(`Description`, { x: 50, y, size: 11, font: boldFont });
      page.drawText(`Amount (INR)`, { x: 450, y, size: 11, font: boldFont });
      y -= 20;

      page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1, color: rgb(0.8, 0.8, 0.8) });
      y -= 20;

      page.drawText(`Subscription Plan Assessment Access`, { x: 50, y, size: 10, font });
      page.drawText(`Rs. ${invoice.amount}`, { x: 450, y, size: 10, font });
      y -= 40;

      page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1, color: rgb(0.8, 0.8, 0.8) });
      y -= 20;

      page.drawText(`Total Amount Paid:`, { x: 320, y, size: 12, font: boldFont });
      page.drawText(`Rs. ${invoice.amount}`, { x: 450, y, size: 12, font: boldFont, color: rgb(0.1, 0.6, 0.2) });

      const pdfBytes = await pdfDoc.save();

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="Invoice-${invoice.invoice_id || invoice.id.slice(0, 8)}.pdf"`);
      res.status(200).send(Buffer.from(pdfBytes));
    } catch (err: any) {
      logger.error("[SubscriptionController.generateInvoicePdf] Error:", err.message || err);
      sendError(res, err.message || "Failed to generate invoice PDF", 500);
    }
  }

  static async toggleAutoRenew(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { subscriptionId, autoRenew } = req.body;
      if (!subscriptionId || typeof autoRenew !== "boolean") {
        sendError(res, "subscriptionId and autoRenew (boolean) are required", 400);
        return;
      }

      const sub = await prisma.user_subscriptions.findUnique({
        where: { id: subscriptionId },
      });

      if (!sub) {
        sendError(res, "Subscription not found", 404);
        return;
      }

      if (sub.user_id !== req.user.id) {
        sendError(res, "Forbidden", 403);
        return;
      }

      if (sub.status !== "active") {
        sendError(res, `Cannot toggle auto-renew on a '${sub.status}' subscription`, 400);
        return;
      }

      const updated = await prisma.user_subscriptions.update({
        where: { id: subscriptionId },
        data: {
          auto_renew: autoRenew,
          updated_at: new Date(),
        },
      });

      sendSuccess(res, {
        id: updated.id,
        autoRenew: updated.auto_renew,
      }, "Auto-renew setting updated");
    } catch (err: any) {
      logger.error("[SubscriptionController.toggleAutoRenew] Error:", err.message || err);
      sendError(res, err.message || "Failed to toggle auto-renew", 500);
    }
  }
}
