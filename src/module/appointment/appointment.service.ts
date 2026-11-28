/** @format */

import type { MedplumContext } from "@medplum";

import { z } from "zod";
import { Transactional } from "@db/transaction.ts";
import * as APIError from "@error/APIError.ts";
import {
  mapAppointment,
  type MappedAppointment,
} from "@shared/util/fhir-mapper.ts";
import { countParam } from "@shared/schemas/common.ts";
import {
  appointmentSearchScope,
  appointmentWindow,
  buildAppointmentResource,
  resolveProviderId,
  type AppointmentBooking,
} from "@module/appointment/helper.ts";
import {
  MedplumSchedulingService,
  type AvailabilityQuery,
  type BookingInput,
} from "@module/schedule/medplum-scheduling.service.ts";
import { medplumService } from "@module/medplum/medplum.service.ts";
import type { PublicUser } from "@module/user/helper.ts";
import {
  applyOverride,
  applyOverrides,
  removeOverride,
  upsertOverride,
  type OverrideInput,
} from "@module/appointment/overlay.ts";
import { AppointmentBase } from "@module/appointment/appointment.base.ts";
import type { FhirAppointment } from "@shared/types/fhir.ts";
import type { ListResult, Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { setDefined } from "@shared/util/object.ts";
import {
  getActiveSubscription,
  deductSubscriptionCredit,
  refundSubscriptionCredit,
  getDoctorConsultationFee,
  createPayment,
  createAppointmentPayment,
  purchaseSubscription,
  type Currency,
  type PaymentStatus,
} from "@module/payment/payment.service.ts";
import { patientProfiles } from "@db/schema/patient.ts";
import { staff } from "@db/schema/staff.ts";
import { appointmentPayments } from "@db/schema/payment.ts";
import { eq } from "drizzle-orm";
import { db } from "@db/db.ts";

export interface AppointmentCategory {
 code: string;
 name: string;
}

export interface Slot {
 start: string;
 end: string;
 available: boolean;
}

const appointmentStatusSchema = z.enum([
 "proposed",
 "pending",
 "awaiting-payment",
 "booked",
 "rescheduled",
 "arrived",
 "fulfilled",
 "cancelled",
 "noshow",
 "entered-in-error",
 "checked-in",
 "waitlist",
]);
export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;

export const appointmentListQuerySchema = z.object({
 patient: z.string().optional(),
 practitioner: z.string().optional(),
 date: z.string().optional(),
 status: appointmentStatusSchema.optional(),
 _count: countParam.default(100),
});
export type AppointmentListQuery = z.infer<typeof appointmentListQuerySchema>;

const appointmentBaseSchema = z.object({
 doctorId: z.string().min(1),
 start: z.string().min(1),
 end: z.string().optional(),
 durationMinutes: z.coerce.number().int().min(5).max(600).optional(),
 type: z.string().optional(),
 description: z.string().optional(),
 categoryId: z.string().optional(),
 facilityId: z.string().optional(),
 billingLocationId: z.string().optional(),
});

export const appointmentBodySchema = appointmentBaseSchema.refine(
 (v) => v.end !== undefined || v.durationMinutes !== undefined,
 { message: "end or durationMinutes is required", path: ["end"] },
);
export type CreateAppointmentInput = z.infer<typeof appointmentBodySchema>;

const appointmentWindowSchema = appointmentBaseSchema.pick({
 start: true,
 end: true,
 durationMinutes: true,
});
export type AppointmentWindowInput = z.infer<typeof appointmentWindowSchema>;

export const slotsQuerySchema = z.object({
 doctorId: z.string().min(1),
 date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
 slotMinutes: z.coerce.number().int().min(5).max(240).optional(),
});
export type SlotsQuery = z.infer<typeof slotsQuerySchema>;

export const appointmentUpdateSchema = z
 .object({
  status: appointmentStatusSchema.optional(),
  start: z.string().min(1).optional(),
  end: z.string().optional(),
  durationMinutes: z.coerce.number().int().min(5).max(600).optional(),
  note: z.string().optional(),
 })
 .refine((v) => Object.values(v).some((x) => x !== undefined), {
  message: "At least one field must be provided",
 });
export type UpdateAppointmentInput = z.infer<typeof appointmentUpdateSchema>;

export const appointmentRescheduleSchema = z.object({
 start: z.string().min(1),
 end: z.string().optional(),
 durationMinutes: z.coerce.number().int().min(5).max(600).optional(),
 note: z.string().optional(),
});
export type RescheduleAppointmentInput = z.infer<
 typeof appointmentRescheduleSchema
>;

type AppointmentListResult = ListResult<MappedAppointment>;

export class AppointmentService {
 static getAppointments = async (
  query: AppointmentListQuery,
  user: PublicUser,
  ctx: MedplumContext,
 ): Promise<Result<AppointmentListResult>> => {
  try {
   const [scope, serr] = await appointmentSearchScope(query, user);
   if (serr || !scope) return [null, serr];

   const bundle = await ctx.client.searchResources("Appointment", {
    _count: 500,
    date: query.date,
    ...scope.params,
   });
   const mapped = bundle
    .filter(
     (a) =>
      !scope.practitionerId ||
      mapAppointment(a).doctorId === scope.practitionerId,
    )
    .map(mapAppointment);

   const [withOverrides, err] = await applyOverrides(mapped);
   if (err || !withOverrides) return [null, err];

   const filtered = query.status
    ? withOverrides.filter((a) => a.status === query.status)
    : withOverrides;

   const items = filtered.slice(0, query._count);
   return [{ total: filtered.length, items }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getAppointment = (id: string, ctx: MedplumContext) => {
  return AppointmentBase.loadAppointment(id, ctx);
 };

 @Transactional()
 static async updateAppointment(
  id: string,
  input: UpdateAppointmentInput,
  userId: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedAppointment>> {
  try {
   const [appointment, loadErr] = await AppointmentBase.loadAppointment(
    id,
    ctx,
   );
   if (loadErr || !appointment) return [null, loadErr];

   const override: OverrideInput = {};
   const set = setDefined(override);
   set("status", input.status);
   set("note", input.note);
   if (input.start) {
    const [window, rescheduleErr] = await AppointmentBase.prepareReschedule(
     appointment,
     {
      start: input.start,
      end: input.end,
      durationMinutes: input.durationMinutes,
     },
     ctx,
    );
    if (rescheduleErr || !window) return [null, rescheduleErr];
    override.start = window.start;
    override.end = window.end;
    if (!input.status) override.status = "rescheduled";
   }

   const [row, err] = await upsertOverride(id, override, userId);
   if (err || !row) return [null, err];

   return [applyOverride(appointment, row), null];
  } catch (e) {
   return [null, asError(e)];
  }
 }

 @Transactional()
 static async accept(
  id: string,
  userId: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedAppointment>> {
  const [appointment, err] = await AppointmentBase.loadAppointment(id, ctx);
  if (err || !appointment) return [null, err];
  return AppointmentBase.setStatus(appointment, "awaiting-payment", userId);
 }

 @Transactional()
 static async confirm(
  id: string,
  userId: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedAppointment>> {
  const [appointment, err] = await AppointmentBase.loadAppointment(id, ctx);
  if (err || !appointment) return [null, err];
  return AppointmentBase.setStatus(appointment, "booked", userId);
 }

 @Transactional()
 static async reschedule(
  id: string,
  input: RescheduleAppointmentInput,
  userId: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedAppointment>> {
  try {
   const [appointment, loadErr] = await AppointmentBase.loadAppointment(
    id,
    ctx,
   );
   if (loadErr || !appointment) return [null, loadErr];

   const [window, windowErr] = await AppointmentBase.prepareReschedule(
    appointment,
    input,
    ctx,
   );
   if (windowErr || !window) return [null, windowErr];

   const [row, err] = await upsertOverride(
    id,
    {
     status: "rescheduled",
     start: window.start,
     end: window.end,
     note: input.note,
    },
    userId,
   );
   if (err || !row) return [null, err];

   return [applyOverride(appointment, row), null];
  } catch (e) {
   return [null, asError(e)];
  }
 }

 @Transactional()
 static async done(
  id: string,
  userId: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedAppointment>> {
  const [appointment, err] = await AppointmentBase.loadAppointment(id, ctx);
  if (err || !appointment) return [null, err];
  return AppointmentBase.setStatus(appointment, "fulfilled", userId);
 }

@Transactional()
  static async cancel(
    id: string,
    userId: string,
    ctx: MedplumContext,
  ): Promise<Result<MappedAppointment>> {
    const [appointment, err] = await AppointmentBase.loadAppointment(id, ctx);
    if (err || !appointment) return [null, err];

    // If appointment was covered by subscription, refund the credit
    if (appointment.id) {
      const [apptPayment] = await db
        .select({ subscriptionId: appointmentPayments.subscriptionId })
        .from(appointmentPayments)
        .where(eq(appointmentPayments.appointmentId, appointment.id))
        .limit(1);

      if (apptPayment?.subscriptionId) {
        await refundSubscriptionCredit(apptPayment.subscriptionId);
      }
    }

    return AppointmentBase.setStatus(appointment, "cancelled", userId);
  }

 @Transactional()
 static async remove(
  id: string,
  user: PublicUser,
  ctx: MedplumContext,
 ): Promise<Result<{ success: true }>> {
  try {
   const [appointment, loadErr] = await AppointmentBase.loadAppointment(
    id,
    ctx,
   );
   if (loadErr || !appointment) return [null, loadErr];
   void user;

   await ctx.client.deleteResource("Appointment", id);
   await removeOverride(id);
   return [{ success: true }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 }

@Transactional()
  static async create(
    input: CreateAppointmentInput,
    user: PublicUser,
    ctx: MedplumContext,
  ): Promise<Result<MappedAppointment>> {
    try {
      const patientId = user.medplum.patientId;
      if (!patientId) {
        return [null, APIError.badRequest("Patient profile is not linked")];
      }

      // Get patient's currency from profile
      const [patientProfile] = await db
        .select({ currency: patientProfiles.currency })
        .from(patientProfiles)
        .where(eq(patientProfiles.userId, user.id))
        .limit(1);

      const currency: Currency = (patientProfile?.currency as Currency) ?? "NGN";

      // Get doctor's consultation fee in patient's currency
      const [doctor] = await db
        .select({
          consultationFeeNgn: staff.consultationFeeNgn,
          consultationFeeCad: staff.consultationFeeCad,
          consultationFeeUsd: staff.consultationFeeUsd,
        })
        .from(staff)
        .where(eq(staff.id, input.doctorId))
        .limit(1);

      const consultationFee = getDoctorConsultationFee(
        doctor as typeof staff.$inferSelect,
        currency,
      );

      // Check for active subscription
      const [subscription, subErr] = await getActiveSubscription(user.id);
      if (subErr) return [null, subErr];

      let paymentId: string | undefined;
      let subscriptionId: string | undefined;
      let paymentStatus: PaymentStatus = "pending";
      let amountMinor: number | undefined;

      if (subscription) {
        // Use subscription credit
        const [deducted, deductErr] = await deductSubscriptionCredit(subscription.id);
        if (deductErr || !deducted) return [null, deductErr];
        subscriptionId = subscription.id;
        paymentStatus = "covered_by_plan";
      } else if (consultationFee) {
        // Direct payment required
        amountMinor = consultationFee;
        const [payment, payErr] = await createPayment({
          userId: user.id,
          amountMinor,
          currency,
          provider: "stripe",
          status: "pending",
          metadata: { doctorId: input.doctorId, appointmentType: "consultation" },
        });
        if (payErr || !payment) return [null, payErr];
        paymentId = payment.id;
        paymentStatus = "pending"; // Will be updated after payment confirmation
      } else {
        return [null, APIError.badRequest("Doctor has not set consultation fee for this currency")];
      }

      // Link patient to clinic after payment confirmation, before booking
      if (ctx.organizationId) {
        const [, linkErr] = await medplumService.linkPatientToClinic(
          patientId,
          ctx.organizationId,
        );
        if (linkErr) return [null, linkErr];
      }

      const window = appointmentWindow(input);
      const [providerId, providerErr] = await resolveProviderId(
        input.doctorId,
        ctx,
      );
      if (providerErr || !providerId) return [null, providerErr];

      const bookingInput: BookingInput = {
        patientId,
        start: window.start,
        end: window.end,
        serviceTypeReference: input.categoryId,
        description: input.description ?? input.type ?? "Visit",
      };

      const [booked, bookErr] = await MedplumSchedulingService.book(
        providerId,
        bookingInput,
        ctx,
      );
      if (bookErr || !booked) {
        // Rollback subscription credit if booking failed
        if (subscriptionId) {
          await refundSubscriptionCredit(subscriptionId);
        }
        return [null, bookErr];
      }

      const appointment = mapAppointment(booked);
      if (!appointment.id) return [appointment, null];

      // Record appointment payment link
      await createAppointmentPayment({
        appointmentId: appointment.id,
        patientId: user.id,
        doctorId: input.doctorId,
        paymentId,
        subscriptionId,
        amountMinor,
        currency,
        paymentStatus,
      });

      const [row, overrideErr] = await upsertOverride(
        appointment.id,
        { status: "pending" },
        user.id,
      );
      if (overrideErr || !row) return [null, overrideErr];
      return [applyOverride(appointment, row), null];
    } catch (e) {
      return [null, asError(e)];
    }
  }

 static categories = (
  ctx: MedplumContext,
 ): Promise<Result<AppointmentCategory[]>> =>
  AppointmentBase.listCategories(ctx);

 static slots = (
  query: SlotsQuery,
  ctx: MedplumContext,
 ): Promise<Result<Slot[]>> => {
  return AppointmentBase.computeSlots(query, ctx);
 };
}
