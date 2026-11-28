/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { db } from "@db/db.ts";
import { eq, and } from "drizzle-orm";
import {
  getSubscriptionPlans,
  purchaseSubscription,
  getActiveSubscription,
  getWallet,
  creditWallet,
  debitWallet,
  createPayment,
  updatePaymentStatus,
  createRefund,
  processRefund,
  updateDoctorFees,
  type DoctorFeeInput,
  type Currency,
} from "@module/payment/payment.service.ts";
import { patientProfiles } from "@db/schema/patient.ts";
import { staff } from "@db/schema/staff.ts";
import { payments } from "@db/schema/payment.ts";
import { wallets } from "@db/schema/payment.ts";
import * as APIError from "@shared/error/APIError.ts";
import { z } from "zod";

export const purchaseSubscriptionSchema = z.object({
  planId: z.string().uuid(),
});

export const creditWalletSchema = z.object({
  amountMinor: z.number().int().positive(),
  reference: z.string().min(1),
  description: z.string().min(1),
});

export const debitWalletSchema = z.object({
  amountMinor: z.number().int().positive(),
  reference: z.string().min(1),
  description: z.string().min(1),
});

export const doctorFeeSchema = z.object({
  consultationFeeNgn: z.number().int().positive().optional(),
  consultationFeeCad: z.number().int().positive().optional(),
  consultationFeeUsd: z.number().int().positive().optional(),
}).refine((v) => v.consultationFeeNgn || v.consultationFeeCad || v.consultationFeeUsd, {
  message: "At least one currency fee must be provided",
});

export const webhookSchema = z.object({
  provider: z.literal("stripe"),
  event: z.string(),
  data: z.record(z.string(), z.unknown()),
});

export const initiatePaymentSchema = z.object({
  amountMinor: z.number().int().positive(),
  currency: z.enum(["NGN", "CAD", "USD"]),
  doctorId: z.string().uuid(),
});

export const refundSchema = z.object({
  paymentId: z.string().uuid(),
  destination: z.enum(["bank", "wallet"]),
  reason: z.string().optional(),
});

export const listPlans = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, { currency?: Currency }>, res: Response) => {
    const [plans, err] = await getSubscriptionPlans(req.query.currency);
    if (err) throw err;
    res.json({ success: true, data: plans });
  },
);

export const getMySubscription = asyncHandler(
  async (req: MedplumRequest, res: Response) => {
    const [subscription, err] = await getActiveSubscription(req.user.id);
    if (err) throw err;
    res.json({ success: true, data: subscription });
  },
);

export const buySubscription = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof purchaseSubscriptionSchema>>, res: Response) => {
    const { planId } = req.body;

    const [patientProfile] = await db
      .select({ currency: patientProfiles.currency })
      .from(patientProfiles)
      .where(eq(patientProfiles.userId, req.user.id))
      .limit(1);

    const currency: Currency = (patientProfile?.currency as Currency) ?? "NGN";

    const [subscription, err] = await purchaseSubscription(req.user.id, planId, currency);
    if (err) throw err;
    res.status(201).json({ success: true, data: subscription });
  },
);

export const getMyWallet = asyncHandler(
  async (req: MedplumRequest, res: Response) => {
    const [wallet, err] = await getWallet(req.user.id);
    if (err) throw err;
    res.json({ success: true, data: wallet });
  },
);

export const addWalletFunds = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof creditWalletSchema>>, res: Response) => {
    const { amountMinor, reference, description } = req.body;

    let [wallet] = await getWallet(req.user.id);
    if (!wallet) {
      const [patientProfile] = await db
        .select({ currency: patientProfiles.currency })
        .from(patientProfiles)
        .where(eq(patientProfiles.userId, req.user.id))
        .limit(1);
      const currency: Currency = (patientProfile?.currency as Currency) ?? "NGN";
      const newWallets = await db
        .insert(wallets)
        .values({ userId: req.user.id, currency, balanceMinor: 0 })
        .onConflictDoNothing()
        .returning();

      if (!newWallets.length) {
        const [existing] = await db
          .select()
          .from(wallets)
          .where(eq(wallets.userId, req.user.id))
          .limit(1);
        wallet = existing!;
      } else {
        wallet = newWallets[0];
      }
    }

    if (!wallet) throw APIError.internalServer("Failed to create wallet");

    const [updated, err] = await creditWallet(wallet.id, amountMinor, reference, description);
    if (err) throw err;
    res.json({ success: true, data: updated });
  },
);

export const spendWalletFunds = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof debitWalletSchema>>, res: Response) => {
    const { amountMinor, reference, description } = req.body;

    const [wallet, walletErr] = await getWallet(req.user.id);
    if (walletErr) throw walletErr;
    if (!wallet) throw APIError.notFound("Wallet not found");

    const [updated, err] = await debitWallet(wallet.id, amountMinor, reference, description);
    if (err) throw err;
    res.json({ success: true, data: updated });
  },
);

export const initiatePayment = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof initiatePaymentSchema>>, res: Response) => {
    const { amountMinor, currency, doctorId } = req.body;

    const [payment, err] = await createPayment({
      userId: req.user.id,
      amountMinor,
      currency,
      provider: "stripe",
      status: "pending",
      metadata: { doctorId, appointmentType: "consultation" },
    });
    if (err || !payment) throw err ?? APIError.internalServer("Failed to create payment");

    res.json({
      success: true,
      data: {
        paymentId: payment.id,
      },
    });
  },
);

export const paymentWebhook = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof webhookSchema>>, res: Response) => {
    const { event, data } = req.body;

    if (event === "payment_intent.succeeded") {
      const paymentIntent = data.object as Record<string, unknown>;
      const reference = paymentIntent.id as string;

      const [payment] = await db
        .select()
        .from(payments)
        .where(eq(payments.providerReference, reference))
        .limit(1);

      if (payment) {
        await updatePaymentStatus(payment.id, "paid", reference);
      }
    }

    res.json({ success: true });
  },
);

export const requestRefund = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof refundSchema>>, res: Response) => {
    const { paymentId, destination, reason } = req.body;

    const [payment] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.userId, req.user.id)))
      .limit(1);

    if (!payment) throw APIError.notFound("Payment not found");
    if (payment.status !== "paid") throw APIError.badRequest("Payment not completed");

    const [refund, err] = await createRefund({
      paymentId,
      amountMinor: payment.amountMinor,
      currency: payment.currency as Currency,
      destination,
      reason,
    });
    if (err || !refund) throw err ?? APIError.internalServer("Failed to create refund");

    if (destination === "wallet") {
      const [wallet] = await getWallet(req.user.id);
      if (wallet) {
        await creditWallet(wallet.id, payment.amountMinor, `refund_${refund.id}`, reason ?? "Refund to wallet");
        await processRefund(refund.id);
      }
    }

    res.json({ success: true, data: refund });
  },
);

export const setDoctorFees = asyncHandler(
  async (req: MedplumRequest<{ doctorId: string }, unknown, z.infer<typeof doctorFeeSchema>>, res: Response) => {
    const { doctorId } = req.params;
    const fees = req.body;

    if (req.user.accountType === "staff" && req.user.activeStaff) {
      const [doctor] = await db
        .select()
        .from(staff)
        .where(and(eq(staff.id, doctorId), eq(staff.clinicId, req.user.activeStaff.clinicId!)))
        .limit(1);

      if (!doctor) throw APIError.forbidden("Doctor not in your clinic");
    }

    const [doctor, err] = await updateDoctorFees(doctorId, fees);
    if (err) throw err;
    res.json({ success: true, data: doctor });
  },
);

export default {
  listPlans,
  getMySubscription,
  buySubscription,
  getMyWallet,
  addWalletFunds,
  spendWalletFunds,
  initiatePayment,
  paymentWebhook,
  requestRefund,
  setDoctorFees,
};