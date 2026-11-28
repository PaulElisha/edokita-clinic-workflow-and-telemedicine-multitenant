/** @format */
import { db } from "@db/db.ts";
import {
 subscriptionPlans,
 patientSubscriptions,
 wallets,
 walletTransactions,
 payments,
 refunds,
 appointmentPayments,
} from "@db/schema/payment.ts";
import { staff } from "@db/schema/staff.ts";
import { patientProfiles } from "@db/schema/patient.ts";
import { users } from "@db/schema/user.ts";
import { eq, and, desc, lt } from "drizzle-orm";
import type {
 Currency,
 PaymentStatus,
 RefundStatus,
 RefundDestination,
 WalletTransactionType,
 SubscriptionPlanStatus,
 PatientSubscriptionStatus,
} from "@db/schema/payment.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import * as APIError from "@shared/error/APIError.ts";
import { z } from "zod";

export type {
 Currency,
 PaymentStatus,
 RefundStatus,
 RefundDestination,
 WalletTransactionType,
 SubscriptionPlanStatus,
 PatientSubscriptionStatus,
};

export const CURRENCY_BY_COUNTRY: Record<string, Currency> = {
 NG: "NGN",
 CA: "CAD",
 US: "USD",
};

export function getCurrencyForCountry(countryCode: string): Currency {
 return CURRENCY_BY_COUNTRY[countryCode.toUpperCase()] ?? "USD";
}

export function getDoctorConsultationFee(
 doctor: typeof staff.$inferSelect,
 currency: Currency,
): number | null {
 switch (currency) {
  case "NGN":
   return doctor.consultationFeeNgn ?? null;
  case "CAD":
   return doctor.consultationFeeCad ?? null;
  case "USD":
   return doctor.consultationFeeUsd ?? null;
 }
}

export async function getActiveSubscription(
 patientId: string,
): Promise<Result<typeof patientSubscriptions.$inferSelect | null>> {
 try {
  const now = new Date();
  const [sub] = await db
   .select()
   .from(patientSubscriptions)
   .where(
    and(
     eq(patientSubscriptions.patientId, patientId),
     eq(patientSubscriptions.status, "active"),
     lt(patientSubscriptions.expiresAt, now),
    ),
   )
   .orderBy(desc(patientSubscriptions.startedAt))
   .limit(1);

  return [sub ?? null, null];
 } catch (e) {
  return [null, asError(e, "getActiveSubscription")];
 }
}

export async function getWallet(
 userId: string,
): Promise<Result<typeof wallets.$inferSelect | null>> {
 try {
  const [wallet] = await db
   .select()
   .from(wallets)
   .where(eq(wallets.userId, userId))
   .limit(1);
  return [wallet ?? null, null];
 } catch (e) {
  return [null, asError(e, "getWallet")];
 }
}

export async function createWallet(
 userId: string,
 currency: Currency,
): Promise<Result<typeof wallets.$inferSelect>> {
 try {
  const [wallet] = await db
   .insert(wallets)
   .values({ userId, currency, balanceMinor: 0 })
   .onConflictDoNothing()
   .returning();

  if (!wallet) {
   const [existing] = await db
    .select()
    .from(wallets)
    .where(eq(wallets.userId, userId))
    .limit(1);
   return [existing!, null];
  }
  return [wallet, null];
 } catch (e) {
  return [null, asError(e, "createWallet")];
 }
}

export async function creditWallet(
 walletId: string,
 amountMinor: number,
 reference: string,
 description: string,
): Promise<Result<typeof wallets.$inferSelect>> {
 try {
  const [wallet] = await db
   .select()
   .from(wallets)
   .where(eq(wallets.id, walletId))
   .limit(1);

  if (!wallet) return [null, APIError.notFound("Wallet not found")];

  const newBalance = wallet.balanceMinor + amountMinor;

  const [updatedWallet] = await db
   .update(wallets)
   .set({ balanceMinor: newBalance, updatedAt: new Date() })
   .where(eq(wallets.id, walletId))
   .returning();

  await db.insert(walletTransactions).values({
   walletId,
   type: "credit",
   amountMinor,
   balanceAfterMinor: newBalance,
   reference,
   description,
  });

  return [updatedWallet!, null];
 } catch (e) {
  return [null, asError(e, "creditWallet")];
 }
}

export async function debitWallet(
 walletId: string,
 amountMinor: number,
 reference: string,
 description: string,
): Promise<Result<typeof wallets.$inferSelect>> {
 try {
  const [wallet] = await db
   .select()
   .from(wallets)
   .where(eq(wallets.id, walletId))
   .limit(1);

  if (!wallet) return [null, APIError.notFound("Wallet not found")];
  if (wallet.balanceMinor < amountMinor) {
   return [null, APIError.badRequest("Insufficient wallet balance")];
  }

  const newBalance = wallet.balanceMinor - amountMinor;

  const [updatedWallet] = await db
   .update(wallets)
   .set({ balanceMinor: newBalance, updatedAt: new Date() })
   .where(eq(wallets.id, walletId))
   .returning();

  await db.insert(walletTransactions).values({
   walletId,
   type: "debit",
   amountMinor,
   balanceAfterMinor: newBalance,
   reference,
   description,
  });

  return [updatedWallet!, null];
 } catch (e) {
  return [null, asError(e, "debitWallet")];
 }
}

export async function createPayment(input: {
 userId: string;
 amountMinor: number;
 currency: Currency;
 provider?: string;
 providerReference?: string;
 reference?: string;
 metadata?: Record<string, unknown>;
 status?: PaymentStatus;
}): Promise<Result<typeof payments.$inferSelect>> {
 try {
  const [payment] = await db
   .insert(payments)
   .values({
    userId: input.userId,
    amountMinor: input.amountMinor,
    currency: input.currency,
    provider: input.provider,
    providerReference: input.providerReference,
    reference: input.reference,
    metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    status: input.status ?? "pending",
   })
   .returning();

  return [payment!, null];
 } catch (e) {
  return [null, asError(e, "createPayment")];
 }
}

export async function updatePaymentStatus(
 paymentId: string,
 status: PaymentStatus,
 providerReference?: string,
): Promise<Result<typeof payments.$inferSelect>> {
 try {
  const [payment] = await db
   .update(payments)
   .set({
    status,
    providerReference: providerReference ?? undefined,
    paidAt: status === "paid" ? new Date() : undefined,
    updatedAt: new Date(),
   })
   .where(eq(payments.id, paymentId))
   .returning();

  if (!payment) return [null, APIError.notFound("Payment not found")];
  return [payment, null];
 } catch (e) {
  return [null, asError(e, "updatePaymentStatus")];
 }
}

export async function createAppointmentPayment(input: {
 appointmentId: string;
 patientId: string;
 doctorId: string;
 paymentId?: string;
 subscriptionId?: string;
 amountMinor?: number;
 currency?: Currency;
 paymentStatus: PaymentStatus;
}): Promise<Result<typeof appointmentPayments.$inferSelect>> {
 try {
  const [apptPayment] = await db
   .insert(appointmentPayments)
   .values({
    appointmentId: input.appointmentId,
    patientId: input.patientId,
    doctorId: input.doctorId,
    paymentId: input.paymentId,
    subscriptionId: input.subscriptionId,
    amountMinor: input.amountMinor,
    currency: input.currency,
    paymentStatus: input.paymentStatus,
   })
   .returning();

  return [apptPayment!, null];
 } catch (e) {
  return [null, asError(e, "createAppointmentPayment")];
 }
}

export async function deductSubscriptionCredit(
 subscriptionId: string,
): Promise<Result<typeof patientSubscriptions.$inferSelect>> {
 try {
  const [sub] = await db
   .select()
   .from(patientSubscriptions)
   .where(eq(patientSubscriptions.id, subscriptionId))
   .limit(1);

  if (!sub) return [null, APIError.notFound("Subscription not found")];
  if (sub.consultationsRemaining <= 0) {
   return [null, APIError.badRequest("No consultations remaining")];
  }
  if (sub.status !== "active") {
   return [null, APIError.badRequest("Subscription not active")];
  }
  if (new Date(sub.expiresAt) <= new Date()) {
   return [null, APIError.badRequest("Subscription expired")];
  }

  const [updated] = await db
   .update(patientSubscriptions)
   .set({
    consultationsRemaining: sub.consultationsRemaining - 1,
    status: sub.consultationsRemaining - 1 === 0 ? "expired" : sub.status,
    updatedAt: new Date(),
   })
   .where(eq(patientSubscriptions.id, subscriptionId))
   .returning();

  return [updated!, null];
 } catch (e) {
  return [null, asError(e, "deductSubscriptionCredit")];
 }
}

export async function refundSubscriptionCredit(
 subscriptionId: string,
): Promise<Result<typeof patientSubscriptions.$inferSelect>> {
 try {
  const [sub] = await db
   .select()
   .from(patientSubscriptions)
   .where(eq(patientSubscriptions.id, subscriptionId))
   .limit(1);

  if (!sub) return [null, APIError.notFound("Subscription not found")];
  if (sub.consultationsRemaining >= sub.consultationsTotal) {
   return [null, APIError.badRequest("Subscription already at max credits")];
  }

  const [updated] = await db
   .update(patientSubscriptions)
   .set({
    consultationsRemaining: sub.consultationsRemaining + 1,
    status: "active",
    updatedAt: new Date(),
   })
   .where(eq(patientSubscriptions.id, subscriptionId))
   .returning();

  return [updated!, null];
 } catch (e) {
  return [null, asError(e, "refundSubscriptionCredit")];
 }
}

export async function createRefund(input: {
 paymentId: string;
 amountMinor: number;
 currency: Currency;
 destination: RefundDestination;
 reason?: string;
}): Promise<Result<typeof refunds.$inferSelect>> {
 try {
  const [refund] = await db
   .insert(refunds)
   .values({
    paymentId: input.paymentId,
    amountMinor: input.amountMinor,
    currency: input.currency,
    destination: input.destination,
    status: "pending",
    reason: input.reason,
   })
   .returning();

  return [refund!, null];
 } catch (e) {
  return [null, asError(e, "createRefund")];
 }
}

export async function processRefund(
 refundId: string,
 providerRefundId?: string,
): Promise<Result<typeof refunds.$inferSelect>> {
 try {
  const [refund] = await db
   .update(refunds)
   .set({
    status: "processed",
    providerRefundId,
    processedAt: new Date(),
    updatedAt: new Date(),
   })
   .where(eq(refunds.id, refundId))
   .returning();

  if (!refund) return [null, APIError.notFound("Refund not found")];
  return [refund, null];
 } catch (e) {
  return [null, asError(e, "processRefund")];
 }
}

export async function getSubscriptionPlans(
 currency?: Currency,
): Promise<Result<(typeof subscriptionPlans.$inferSelect)[]>> {
 try {
  const query = db
   .select()
   .from(subscriptionPlans)
   .where(eq(subscriptionPlans.status, "active"))
   .orderBy(subscriptionPlans.priceNgn);

  const plans = await query;
  return [plans, null];
 } catch (e) {
  return [null, asError(e, "getSubscriptionPlans")];
 }
}

export async function purchaseSubscription(
 patientId: string,
 planId: string,
 currency: Currency,
): Promise<Result<typeof patientSubscriptions.$inferSelect>> {
 try {
  const [plan] = await db
   .select()
   .from(subscriptionPlans)
   .where(
    and(
     eq(subscriptionPlans.id, planId),
     eq(subscriptionPlans.status, "active"),
    ),
   )
   .limit(1);

  if (!plan) return [null, APIError.notFound("Plan not found")];

  const existingActive = await getActiveSubscription(patientId);
  if (existingActive[0]) {
   return [
    null,
    APIError.conflict("Patient already has an active subscription"),
   ];
  }

  const now = new Date();
  const expiresAt = new Date(
   now.getTime() + plan.validityDays * 24 * 60 * 60 * 1000,
  );

  const [subscription] = await db
   .insert(patientSubscriptions)
   .values({
    patientId,
    planId,
    consultationsTotal: plan.consultationCount,
    consultationsRemaining: plan.consultationCount,
    status: "active",
    startedAt: now,
    expiresAt,
   })
   .returning();

  return [subscription!, null];
 } catch (e) {
  return [null, asError(e, "purchaseSubscription")];
 }
}

export const doctorFeeSchema = z.object({
 consultationFeeNgn: z.number().int().positive().optional(),
 consultationFeeCad: z.number().int().positive().optional(),
 consultationFeeUsd: z.number().int().positive().optional(),
});
export type DoctorFeeInput = z.infer<typeof doctorFeeSchema>;

export async function updateDoctorFees(
 doctorId: string,
 fees: DoctorFeeInput,
): Promise<Result<typeof staff.$inferSelect>> {
 try {
  const [doctor] = await db
   .update(staff)
   .set({
    consultationFeeNgn: fees.consultationFeeNgn,
    consultationFeeCad: fees.consultationFeeCad,
    consultationFeeUsd: fees.consultationFeeUsd,
   })
   .where(eq(staff.id, doctorId))
   .returning();

  if (!doctor) return [null, APIError.notFound("Doctor not found")];
  return [doctor, null];
 } catch (e) {
  return [null, asError(e, "updateDoctorFees")];
 }
}
