import { Response } from "express";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { getAdminClient } from "../config/supabase";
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
      const adminClient = getAdminClient();

      const { data: rolesData } = await adminClient
        .from("user_roles")
        .select("roles(code)")
        .eq("user_id", req.user.id)
        .maybeSingle();

      const userRole = (rolesData as any)?.roles?.code || "student";

      const settings = await SubscriptionService.getSettings();

      const { data: plansData } = await adminClient
        .from("subscription_plans")
        .select(`
          *,
          durations:subscription_plan_durations(*)
        `)
        .eq("is_archived", false)
        .order("sort_order", { ascending: true });

      const filteredPlans = (plansData || []).filter((p: any) => {
        if (!p.visible_roles || p.visible_roles.length === 0) return true;
        return p.visible_roles.includes("all") || p.visible_roles.includes(userRole);
      });

      const { data: currentSub } = await adminClient
        .from("user_subscriptions")
        .select(`
          id,
          user_id,
          plan_id,
          status,
          starts_at,
          ends_at,
          auto_renew,
          created_at,
          plan:subscription_plans(*)
        `)
        .eq("user_id", req.user.id)
        .in("status", ["active", "grace_period", "renewal_pending"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { data: pastSubs } = await adminClient
        .from("user_subscriptions")
        .select(`
          id,
          user_id,
          plan_id,
          status,
          starts_at,
          ends_at,
          auto_renew,
          created_at,
          plan:subscription_plans(*)
        `)
        .eq("user_id", req.user.id)
        .order("created_at", { ascending: false })
        .limit(10);

      const { data: invoices } = await adminClient
        .from("billing_invoices")
        .select("*")
        .eq("user_id", req.user.id)
        .order("created_at", { ascending: false })
        .limit(10);

      sendSuccess(res, {
        settings,
        plans: filteredPlans,
        currentSubscription: currentSub || null,
        history: pastSubs || [],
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

      const adminClient = getAdminClient();
      const entitlement = await SubscriptionService.getSubscriptionEntitlement(req.user.id);

      const { data: targetPlan } = await adminClient
        .from("subscription_plans")
        .select("*, durations:subscription_plan_durations(*)")
        .eq("id", planId)
        .single();

      if (!targetPlan) {
        sendError(res, "Target plan not found", 404);
        return;
      }

      const durationRec = (targetPlan.durations || []).find((d: any) => d.duration_type === durationType);
      const originalPrice = durationRec ? Number(durationRec.price) : Number(targetPlan.price || 0);

      sendSuccess(res, {
        eligible: true,
        action: "AVAILABLE",
        reason: "Plan available for purchase",
        currentPlan: entitlement.plan || null,
        targetPlan,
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
      const adminClient = getAdminClient();

      const { data: address } = await adminClient
        .from("billing_addresses")
        .select("*")
        .eq("user_id", req.user.id)
        .eq("is_default", true)
        .maybeSingle();

      const { data: profile } = await adminClient
        .from("user_profiles")
        .select("display_name, first_name, last_name")
        .eq("user_id", req.user.id)
        .maybeSingle();

      const { data: userData } = await adminClient
        .from("users")
        .select("email, phone")
        .eq("id", req.user.id)
        .maybeSingle();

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
      const adminClient = getAdminClient();
      const addressData = req.body;

      const { data: address, error } = await adminClient
        .from("billing_addresses")
        .upsert({
          user_id: req.user.id,
          ...addressData,
          is_default: true,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw new Error(error.message);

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
      const adminClient = getAdminClient();

      const { data: invoice, error } = await adminClient
        .from("billing_invoices")
        .select(`
          *,
          user:users(email, phone),
          payment:payments(gateway_payment_id, payment_method, amount)
        `)
        .eq("id", id)
        .maybeSingle();

      if (error || !invoice) {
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
      page.drawText(`Invoice No: ${invoice.invoice_number || invoice.id.slice(0, 8)}`, { x: 400, y, size: 10, font });
      y -= 25;

      page.drawText(`Date: ${new Date(invoice.created_at).toLocaleDateString()}`, { x: 400, y, size: 10, font });
      y -= 40;

      page.drawText(`Billed To:`, { x: 50, y, size: 12, font: boldFont });
      y -= 15;
      page.drawText(`Email: ${invoice.user?.email || "N/A"}`, { x: 50, y, size: 10, font });
      y -= 15;
      page.drawText(`Phone: ${invoice.user?.phone || "N/A"}`, { x: 50, y, size: 10, font });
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
      res.setHeader("Content-Disposition", `attachment; filename="Invoice-${invoice.invoice_number || invoice.id.slice(0, 8)}.pdf"`);
      res.status(200).send(Buffer.from(pdfBytes));
    } catch (err: any) {
      logger.error("[SubscriptionController.generateInvoicePdf] Error:", err.message || err);
      sendError(res, err.message || "Failed to generate invoice PDF", 500);
    }
  }
}
