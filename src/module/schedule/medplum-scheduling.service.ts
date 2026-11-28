/** @format */

import type { MedplumContext } from "@medplum";
import type { Parameters } from "@medplum/fhirtypes";
import { db } from "@db/db.ts";
import { appointmentBookings } from "@db/schema/appointment.ts";
import * as APIError from "@error/APIError.ts";
import type {
 FhirAppointment,
 FhirBundle,
} from "@shared/types/fhir.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const availabilityQuerySchema = z.object({
 start: z.string().min(1),
 end: z.string().min(1),
 serviceTypeReference: z.string().optional(),
});
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

export const bookingBodySchema = z
 .object({
  patientId: z.string().min(1).optional(),
  start: z.string().min(1),
  end: z.string().min(1),
  serviceTypeReference: z.string().optional(),
  description: z.string().optional(),
 })
 .refine(
  (input) =>
   new Date(input.end).getTime() > new Date(input.start).getTime(),
  {
   message: "end must be after start",
   path: ["end"],
  },
 );
export type BookingBody = z.infer<typeof bookingBodySchema>;
export type BookingInput = BookingBody & { patientId: string };

type SchedulingResponse = FhirBundle | Parameters;

function findBundle(response: SchedulingResponse): FhirBundle {
 if (response.resourceType === "Bundle") return response;
 const bundle = response.parameter?.find(
  (parameter) => parameter.resource?.resourceType === "Bundle",
 )?.resource;
 if (bundle?.resourceType !== "Bundle") {
  throw APIError.medplum(
   "Medplum scheduling response did not include a Bundle",
  );
 }
 return bundle;
}

function findAppointment(
 bundle: FhirBundle,
 start: string,
 end: string,
): FhirAppointment | undefined {
 const startTime = new Date(start).getTime();
 const endTime = new Date(end).getTime();
 const appointments = (bundle.entry ?? [])
  .map((entry) => entry.resource)
  .filter(
   (resource): resource is FhirAppointment =>
    resource?.resourceType === "Appointment",
  );
 return (
  appointments.find((appointment) => {
   if (!appointment.start) return false;
   const appointmentStart = new Date(appointment.start).getTime();
   const appointmentEnd = appointment.end
    ? new Date(appointment.end).getTime()
    : appointmentStart;
   return appointmentStart === startTime && appointmentEnd === endTime;
  }) ?? appointments[0]
 );
}

function bookedAppointment(bundle: FhirBundle): FhirAppointment | undefined {
 return (bundle.entry ?? [])
  .map((entry) => entry.resource)
  .find(
   (resource): resource is FhirAppointment =>
    resource?.resourceType === "Appointment",
  );
}

async function resolveScheduleReference(
 practitionerId: string,
 ctx: MedplumContext,
): Promise<Result<string>> {
 try {
  const schedules = await ctx.client.searchResources("Schedule", {
   actor: `Practitioner/${practitionerId}`,
   _count: 1,
  });
  const schedule = schedules[0];
  if (!schedule?.id) {
   return [
    null,
    APIError.notFound("No schedule is configured for this practitioner"),
   ];
  }
  return [`Schedule/${schedule.id}`, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

async function releaseBooking(bookingKey: string): Promise<void> {
 await db
  .delete(appointmentBookings)
  .where(eq(appointmentBookings.bookingKey, bookingKey))
  .catch(() => undefined);
}

async function loadBookedAppointment(
 appointmentId: string,
 ctx: MedplumContext,
): Promise<Result<FhirAppointment>> {
 try {
  return [await ctx.client.readResource("Appointment", appointmentId), null];
 } catch (e) {
  return [null, asError(e)];
 }
}

export class MedplumSchedulingService {
 static findAvailability = async (
  practitionerId: string,
  query: AvailabilityQuery,
  ctx: MedplumContext,
 ): Promise<Result<FhirBundle>> => {
  try {
   const [scheduleReference, scheduleError] =
    await resolveScheduleReference(practitionerId, ctx);
   if (scheduleError || !scheduleReference) {
    return [null, scheduleError];
   }

   const url = ctx.client.fhirUrl("Appointment", "$find");
   url.searchParams.set("start", query.start);
   url.searchParams.set("end", query.end);
   url.searchParams.set("schedule", scheduleReference);
   if (query.serviceTypeReference) {
    url.searchParams.set(
     "service-type-reference",
     query.serviceTypeReference,
    );
   }

   const response = await ctx.client.get<SchedulingResponse>(url);
   return [findBundle(response), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static book = async (
  practitionerId: string,
  input: BookingInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirAppointment>> => {
  const start = new Date(input.start);
  const end = new Date(input.end);
  if (
   Number.isNaN(start.getTime()) ||
   Number.isNaN(end.getTime()) ||
   end <= start
  ) {
   return [null, APIError.badRequest("Invalid booking time range")];
  }

  const bookingKey = [
   practitionerId,
   input.patientId,
   start.toISOString(),
   end.toISOString(),
   input.serviceTypeReference ?? "",
  ].join("|");

  try {
   const [existing] = await db
    .select()
    .from(appointmentBookings)
    .where(eq(appointmentBookings.bookingKey, bookingKey))
    .limit(1);

   if (existing?.appointmentId) {
    return await loadBookedAppointment(existing.appointmentId, ctx);
   }
   if (existing) {
    return [null, APIError.conflict("This booking is already in progress")];
   }

   const [reservation] = await db
    .insert(appointmentBookings)
    .values({
     bookingKey,
     practitionerId,
     patientId: input.patientId,
     start,
     end,
     serviceTypeReference: input.serviceTypeReference,
    })
    .onConflictDoNothing()
    .returning();

   if (!reservation) {
    const [raced] = await db
     .select()
     .from(appointmentBookings)
     .where(eq(appointmentBookings.bookingKey, bookingKey))
     .limit(1);
    if (raced?.appointmentId) {
     return await loadBookedAppointment(raced.appointmentId, ctx);
    }
    return [null, APIError.conflict("This booking is already in progress")];
   }

   let booked: FhirAppointment;
   try {
    const [availability, availabilityError] = await this.findAvailability(
     practitionerId,
     {
      start: start.toISOString(),
      end: end.toISOString(),
      serviceTypeReference: input.serviceTypeReference,
     },
     ctx,
    );
    if (availabilityError || !availability) {
     await releaseBooking(bookingKey);
     return [null, availabilityError];
    }

    const available = findAppointment(
     availability,
     start.toISOString(),
     end.toISOString(),
    );
    if (!available) {
     await releaseBooking(bookingKey);
     return [
      null,
      APIError.notFound("No available slot for the requested time"),
     ];
    }

    const patientReference = `Patient/${input.patientId}`;
    const participants = [...(available.participant ?? [])];
    if (
     !participants.some(
      (participant) =>
       participant.actor?.reference === patientReference,
     )
    ) {
     participants.push({
      actor: { reference: patientReference },
      status: "accepted",
      type: [{ coding: [{ code: "PART" }], text: "Patient" }],
     });
    }

    const appointment = ctx.withTenant({
     ...available,
     ...(input.description ? { description: input.description } : {}),
     participant: participants,
    });

    const parameters: Parameters = {
     resourceType: "Parameters",
     parameter: [{ name: "appointment", resource: appointment }],
    };
    const response = await ctx.client.post<SchedulingResponse>(
     ctx.client.fhirUrl("Appointment", "$book"),
     parameters,
    );
    booked = bookedAppointment(findBundle(response)) ?? appointment;
   } catch (e) {
    await releaseBooking(bookingKey);
    return [null, asError(e)];
   }

   if (booked.id) {
    try {
     await db
      .update(appointmentBookings)
      .set({ appointmentId: booked.id })
      .where(eq(appointmentBookings.bookingKey, bookingKey));
    } catch {
     return [booked, null];
    }
   }
   return [booked, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };
}

