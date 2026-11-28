/** @format */
import { Router } from "express";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import { validate } from "@middleware/validate.ts";
import PaymentController, {
  purchaseSubscriptionSchema,
  creditWalletSchema,
  debitWalletSchema,
  doctorFeeSchema,
  webhookSchema,
  initiatePaymentSchema,
  refundSchema,
} from "@module/payment/payment.controller.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { idParamSchema } from "@shared/schemas/params.ts";

const router = Router();

// All routes require authentication (except webhook)
router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

// ==================== SUBSCRIPTION ROUTES ====================
// Patient: view available plans
router.get(
  "/plans",
  roleGuard("patient"),
  validate(z.object({ currency: z.enum(["NGN", "CAD", "USD"]).optional() }), "query"),
  PaymentController.listPlans,
);

// Patient: view active subscription
router.get(
  "/subscription",
  roleGuard("patient"),
  PaymentController.getMySubscription,
);

// Patient: purchase subscription
router.post(
  "/subscription",
  roleGuard("patient"),
  validate(purchaseSubscriptionSchema),
  PaymentController.buySubscription,
);

// ==================== WALLET ROUTES ====================
// Patient: view wallet
router.get(
  "/wallet",
  roleGuard("patient"),
  PaymentController.getMyWallet,
);

// Patient: add funds to wallet
router.post(
  "/wallet/credit",
  roleGuard("patient"),
  validate(creditWalletSchema),
  PaymentController.addWalletFunds,
);

// Patient: spend wallet funds
router.post(
  "/wallet/debit",
  roleGuard("patient"),
  validate(debitWalletSchema),
  PaymentController.spendWalletFunds,
);

// ==================== PAYMENT ROUTES ====================
// Patient: initiate payment for consultation
router.post(
  "/initiate",
  roleGuard("patient"),
  validate(initiatePaymentSchema),
  PaymentController.initiatePayment,
);

// ==================== WEBHOOK ROUTES (no auth, public) ====================
// Paystack/Stripe webhooks - must be before auth middleware
router.post(
  "/webhook",
  validate(webhookSchema),
  PaymentController.paymentWebhook,
);

// ==================== REFUND ROUTES ====================
// Patient: request refund
router.post(
  "/refund",
  roleGuard("patient"),
  validate(refundSchema),
  PaymentController.requestRefund,
);

// ==================== DOCTOR/CLINIC ADMIN ROUTES ====================
// Doctor: set own consultation fees
router.patch(
  "/doctors/:doctorId/fees",
  roleGuard("doctor"),
  validate(idParamSchema, "params"),
  validate(doctorFeeSchema),
  PaymentController.setDoctorFees,
);

// Clinic Admin: set doctor fees in their clinic
router.patch(
  "/clinics/:clinicId/doctors/:doctorId/fees",
  roleGuard("clinic_manager", "admin"),
  validate(idParamSchema, "params"),
  validate(doctorFeeSchema),
  PaymentController.setDoctorFees,
);

import { z } from "zod";

export default router;