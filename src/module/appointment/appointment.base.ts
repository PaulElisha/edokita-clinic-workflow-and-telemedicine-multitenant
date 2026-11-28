/** @format */

import type { MedplumContext } from "@medplum";

import { addMinutes, isAfter, isValid, parseISO, set } from "date-fns";
import * as APIError from "@error/APIError.ts";
import type {
 AppointmentStatus,
 SlotsQuery,
 Slot,
} from "@module/appointment/appointment.service.ts";
import {
 appointmentWindow,
 assertNoConflict,
 DEFAULT_DURATION_MINUTES,
 fetchBookedWindows,
 overlaps,
} from "@module/appointment/helper.ts";
import {
 applyOverride,
 applyOverrideById,
 upsertOverride,
} from "@module/appointment/overlay.ts";
import { resolveWorkingHours } from "@module/schedule/helper.ts";
import asError from "@shared/error/as-error.ts";
import type { Result } from "@shared/types.ts";
import {
 mapAppointment,
 type MappedAppointment,
} from "@shared/util/fhir-mapper.ts";

const APPOINTMENT_TYPE_VALUESET = "appointment-type";

export interface AppointmentCategory {
 code: string;
 name: string;
}

export class AppointmentBase {
 static async loadAppointment(
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedAppointment>> {
  try {
   const resource = await ctx.client.readResource("Appointment", id);
   return applyOverrideById(mapAppointment(resource));
  } catch (e) {
   return [null, asError(e)];
  }
 }

 static async prepareReschedule(
  appointment: MappedAppointment,
  input: {
   start: string;
   end?: string;
   durationMinutes?: number;
  },
  ctx: MedplumContext,
 ): Promise<Result<{ start: Date; end: Date }>> {
  const id = appointment.id!;
  if (!appointment.start) {
   return [null, APIError.badRequest("Appointment has no scheduled start")];
  }
  if (new Date(appointment.start).getTime() <= Date.now()) {
   return [
    null,
    APIError.badRequest(
     "Appointments can only be rescheduled before their scheduled start",
    ),
   ];
  }

  let durationMinutes = input.durationMinutes;
  if (input.end === undefined && durationMinutes === undefined) {
   const currentStart = new Date(appointment.start).getTime();
   const currentEnd = appointment.end
    ? new Date(appointment.end).getTime()
    : undefined;
   if (currentEnd && currentEnd > currentStart) {
    durationMinutes = Math.max(
     1,
     Math.round((currentEnd - currentStart) / 60000),
    );
   }
  }

  const window = appointmentWindow({
   start: input.start,
   end: input.end,
   durationMinutes,
  });
  if (new Date(window.start).getTime() <= Date.now()) {
   return [
    null,
    APIError.badRequest("The new appointment time must be in the future"),
   ];
  }
  if (new Date(window.end).getTime() <= new Date(window.start).getTime()) {
   return [null, APIError.badRequest("end must be after start")];
  }

  if (appointment.doctorId) {
   const [, conflict] = await assertNoConflict(
    appointment.doctorId,
    window,
    id,
    ctx,
   );
   if (conflict) return [null, conflict];
  }

  return [{ start: new Date(window.start), end: new Date(window.end) }, null];
 }

 static async setStatus(
  appointment: MappedAppointment,
  status: AppointmentStatus,
  userId: string,
 ): Promise<Result<MappedAppointment>> {
  try {
   const id = appointment.id!;
   if (appointment.status === status) return [appointment, null];

   const [row, err] = await upsertOverride(id, { status }, userId);
   if (err || !row) return [null, err];

   return [applyOverride(appointment, row), null];
  } catch (e) {
   return [null, asError(e)];
  }
 }

 static async computeSlots(
  query: SlotsQuery,
  ctx: MedplumContext,
 ): Promise<Result<Slot[]>> {
  try {
   // Use Medplum-native $find operation for slot discovery
   const { MedplumSchedulingService } =
    await import("@module/schedule/medplum-scheduling.service.ts");

   const schedules = await ctx.client.searchResources("Schedule", {
    actor: `Practitioner/${query.doctorId}`,
    _count: 10,
   });

   if (!schedules.length) {
    return [[], null];
   }

   const allSlots: Slot[] = [];
   const slotMinutes = query.slotMinutes ?? 30;

   for (const schedule of schedules) {
    if (!schedule.id) continue;

    const [availability, err] = await MedplumSchedulingService.findAvailability(
     query.doctorId,
     {
      start: query.date + "T00:00:00",
      end: query.date + "T23:59:59",
      serviceTypeReference: undefined,
     },
     ctx,
    );

    if (err || !availability) continue;

    const dayStart = parseISO(query.date + "T00:00:00");
    const dayEnd = set(dayStart, { hours: 23, minutes: 59, seconds: 59 });

    const entries = (availability.entry ?? [])
     .map((e) => e.resource)
     .filter((r) => r?.resourceType === "Slot") as Array<{
     resourceType: string;
     start?: string;
     end?: string;
     freeBusyType?: string;
    }>;

    for (const slot of entries) {
     if (!slot.start || !slot.end) continue;
     const slotStart = new Date(slot.start);
     const slotEnd = new Date(slot.end);
     if (!isValid(slotStart) || !isValid(slotEnd)) continue;
     if (isAfter(slotStart, dayEnd) || isAfter(dayStart, slotEnd)) continue;

     allSlots.push({
      start: slot.start,
      end: slot.end,
      available: slot.freeBusyType === "free",
     });
    }
   }

   // If no Schedule/Slot resources found, fall back to local schedule
   if (allSlots.length === 0) {
    return this.computeSlotsLocal(query, ctx);
   }

   // Sort and deduplicate slots
   allSlots.sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
   );
   const uniqueSlots = allSlots.filter(
    (slot, index, self) =>
     index ===
     self.findIndex((s) => s.start === slot.start && s.end === slot.end),
   );

   return [uniqueSlots, null];
  } catch (e) {
   // Fallback to local schedule computation on error
   return this.computeSlotsLocal(query, ctx);
  }
 }

 static async computeSlotsLocal(
  query: SlotsQuery,
  ctx: MedplumContext,
 ): Promise<Result<Slot[]>> {
  try {
   const day = parseISO(query.date);
   if (!isValid(day)) return [null, APIError.badRequest("Invalid date")];
   const [schedule, serr] = await resolveWorkingHours(query.doctorId, day);
   if (serr || !schedule) {
    return [null, serr];
   }
   const slotMinutes =
    query.slotMinutes ?? schedule.slotMinutes ?? DEFAULT_DURATION_MINUTES;
   const [startHour, startMinute] = schedule.start.split(":").map(Number);
   const [endHour, endMinute] = schedule.end.split(":").map(Number);

   const dayEnd = set(day, {
    hours: endHour,
    minutes: endMinute,
    seconds: 0,
    milliseconds: 0,
   });
   const [booked, err] = await fetchBookedWindows(
    query.doctorId,
    query.date,
    undefined,
    ctx,
   );
   if (err || !booked) return [null, err];

   const slots: Slot[] = [];
   for (
    let cursor = set(day, {
      hours: startHour,
      minutes: startMinute,
      seconds: 0,
      milliseconds: 0,
     }),
     end = addMinutes(cursor, slotMinutes);
    !isAfter(end, dayEnd);
    cursor = end, end = addMinutes(cursor, slotMinutes)
   ) {
    slots.push({
     start: cursor.toISOString(),
     end: end.toISOString(),
     available: !booked.some((b) =>
      overlaps({ start: cursor.getTime(), end: end.getTime() }, b),
     ),
    });
   }

   return [slots, null];
  } catch (e) {
   return [null, asError(e)];
  }
 }

 static async listCategories(
  ctx: MedplumContext,
 ): Promise<Result<AppointmentCategory[]>> {
  try {
   const valueSets = await ctx.client.searchResources("ValueSet", {});
   const valueSet = valueSets.find(
    (resource) => resource.id === APPOINTMENT_TYPE_VALUESET,
   );
   const categories = (valueSet?.compose?.include ?? []).flatMap((include) =>
    (include.concept ?? []).map((concept) => ({
     code: concept.code ?? "",
     name: concept.display ?? "",
    })),
   );
   return [categories, null];
  } catch (e) {
   return [null, asError(e)];
  }
 }
}
