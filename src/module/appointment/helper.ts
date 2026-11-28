/** @format */

import type { MedplumContext } from "@medplum";

import * as APIError from "@error/APIError.ts";
import type {
 AppointmentListQuery,
 AppointmentWindowInput,
 CreateAppointmentInput,
} from "@module/appointment/appointment.service.ts";
import type { FhirAppointment } from "@shared/types/fhir.ts";
import type { Result } from "@shared/types.ts";
import { toDateString } from "@shared/util/date.ts";
import {
 addMinutes,
 differenceInSeconds,
 isValid,
} from "date-fns";
import asError from "@shared/error/as-error.ts";
import {
 mapAppointment,
 type MappedAppointment,
 type MappedParticipant,
} from "@shared/util/fhir-mapper.ts";
import { getOverrides, overrideIsInactive } from "@module/appointment/overlay.ts";
import type { PublicUser } from "@module/user/helper.ts";

export const DEFAULT_DURATION_MINUTES = 30;
export const APPOINTMENT_FETCH_CAP = 500;

export interface AppointmentWindow {
 start: string;
 end: string;
}

export function appointmentWindow(
 input: AppointmentWindowInput,
): AppointmentWindow {
 const start = new Date(input.start);
 const end = input.end
  ? new Date(input.end)
  : addMinutes(start, input.durationMinutes ?? DEFAULT_DURATION_MINUTES);
 return { start: start.toISOString(), end: end.toISOString() };
}

export interface AppointmentBooking {
 patientId: string;
 window: AppointmentWindow;
}

export interface AppointmentSearchScope {
 params: Record<string, string | number | boolean | undefined>;
 practitionerId?: string;
}

export async function appointmentSearchScope(
 query: AppointmentListQuery,
 user: PublicUser,
): Promise<Result<AppointmentSearchScope>> {
 if (user.medplum.patientId) {
  return [{ params: { patient: `Patient/${user.medplum.patientId}` } }, null];
 }

 const params: Record<string, string | number | boolean | undefined> = {};
 if (query.patient) params.patient = `Patient/${query.patient}`;

 const practitionerId = user.medplum.practitionerId ?? query.practitioner;
 return [{ params, practitionerId }, null];
}

export function buildAppointmentResource(
 input: CreateAppointmentInput,
 booking: AppointmentBooking,
 providerId?: string,
): FhirAppointment {
 const start = new Date(booking.window.start);
 const durationSeconds = Math.max(
  1,
  differenceInSeconds(new Date(booking.window.end), start),
 );

 const participant: FhirAppointment["participant"] = [
  {
   actor: { reference: `Patient/${booking.patientId}` },
   status: "accepted",
   type: [{ coding: [{ code: "PART" }], text: "Patient" }],
  },
 ];
 if (providerId) {
  participant.push({
   actor: { reference: `Practitioner/${providerId}` },
   status: "accepted",
   type: [{ coding: [{ code: "PPRF" }], text: "Primary Performer" }],
  });
 }

 return {
  resourceType: "Appointment",
  status: "booked",
  start: start.toISOString(),
  end: booking.window.end,
  minutesDuration: Math.max(1, Math.round(durationSeconds / 60)),
  description: input.description ?? input.type ?? "Visit",
  comment: input.type ?? undefined,
  appointmentType: input.type ? { text: input.type } : undefined,
  serviceCategory: input.categoryId
   ? [{ coding: [{ code: input.categoryId }] }]
   : undefined,
  participant,
  ...(input.facilityId
   ? { location: [{ location: { reference: `Location/${input.facilityId}` } }] }
   : {}),
 };
}

export async function resolveProviderId(
 providerId: string,
 ctx: MedplumContext,
): Promise<Result<string>> {
 try {
  const practitioner = await ctx.client.readResource("Practitioner", providerId);
  if (!practitioner.id) return [null, APIError.badRequest("Invalid doctorId")];
  return [practitioner.id, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

interface TimeWindow {
 start: number;
 end: number;
}

export async function fetchBookedWindows(
 doctorId: string,
 date: string,
 excludeId: string | undefined,
 ctx: MedplumContext,
): Promise<Result<TimeWindow[]>> {
 try {
  const appointments = await ctx.client.searchResources("Appointment", {
   date,
   _count: APPOINTMENT_FETCH_CAP,
  });

  const filtered = appointments
   .filter((a) => !excludeId || a.id !== excludeId)
   .filter((a) => mapAppointment(a).doctorId === doctorId);

  const [overrides] = await getOverrides(
   filtered.map((a) => a.id).filter((id): id is string => Boolean(id)),
  );

  const windows = filtered
   .map((a) => {
    const override = a.id ? overrides?.get(a.id) : undefined;
    if (override && overrideIsInactive(override.status)) return null;
    const start = new Date(override?.start ?? a.start ?? 0);
    if (!isValid(start)) return null;
    const rawEnd = override?.end ?? a.end;
    const end = rawEnd
     ? new Date(rawEnd)
     : addMinutes(start, DEFAULT_DURATION_MINUTES);
    return { start: start.getTime(), end: end.getTime() };
   })
   .filter((w): w is TimeWindow => w !== null);

  return [windows, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

export function overlaps(a: TimeWindow, b: TimeWindow): boolean {
 return a.start < b.end && b.start < a.end;
}

export async function assertNoConflict(
 doctorId: string,
 window: AppointmentWindow,
 excludeId: string | undefined,
 ctx: MedplumContext,
): Promise<Result<void>> {
 try {
  const proposed: TimeWindow = {
   start: new Date(window.start).getTime(),
   end: new Date(window.end).getTime(),
  };
  const [booked, err] = await fetchBookedWindows(
   doctorId,
   toDateString(new Date(window.start)),
   excludeId,
   ctx,
  );
  if (err || !booked) return [null, err];

  if (booked.some((b) => overlaps(proposed, b))) {
   return [
    null,
    APIError.conflict(
     "The provider already has an appointment in that time slot",
    ),
   ];
  }
  return [undefined, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

export function fallbackAppointment(
 input: CreateAppointmentInput,
 booking: AppointmentBooking,
): MappedAppointment {
 const participants: MappedParticipant[] = [
  {
   role: "PART",
   type: ["Patient"],
   actorType: "Patient",
   actorId: booking.patientId,
   status: "accepted",
  },
  {
   role: "PPRF",
   type: ["Primary Performer"],
   actorType: "Practitioner",
   actorId: input.doctorId,
   status: "accepted",
  },
 ];
 return {
  resourceType: "Appointment",
  status: "pending",
  start: booking.window.start,
  end: booking.window.end,
  type: input.type ?? "Visit",
  description: input.description,
  participants,
  patientId: booking.patientId,
  doctorId: input.doctorId,
 };
}
