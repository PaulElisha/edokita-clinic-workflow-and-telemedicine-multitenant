/** @format */

import type { MedplumContext } from "@medplum";

import * as APIError from "@shared/error/APIError.ts";
import {
 buildAppointmentResource,
 fetchPatientAppointments,
} from "@module/receptionist/helper.ts";
import { medplumService } from "@module/medplum/medplum.service.ts";
import type { FhirAppointment, FhirPatient } from "@shared/types/fhir.ts";
import type { ListResult, Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { z } from "zod";

export const appointmentBodySchema = z.object({
 patientId: z.string().min(1),
 practitionerId: z.string().optional(),
 serviceType: z.string().optional(),
 appointmentType: z.string().optional(),
 reasonCode: z.string().optional(),
 start: z.string().min(1),
 end: z.string().min(1),
 minutesDuration: z.coerce.number().int().positive().optional(),
 status: z
  .enum([
   "proposed",
   "pending",
   "booked",
   "arrived",
   "fulfilled",
   "cancelled",
   "noshow",
   "entered-in-error",
  ])
  .optional(),
 comment: z.string().optional(),
});
export type CreateAppointmentInput = z.infer<typeof appointmentBodySchema>;

export const patientRegistrationSchema = z.object({
 firstName: z.string().min(1),
 lastName: z.string().min(1),
 birthDate: z.string().optional(),
 gender: z.enum(["male", "female", "other", "unknown"]).optional(),
 phone: z.string().optional(),
 email: z.string().email().optional(),
 address: z
  .object({
   line: z.array(z.string()).optional(),
   city: z.string().optional(),
   state: z.string().optional(),
   postalCode: z.string().optional(),
   country: z.string().optional(),
  })
  .optional(),
});
export type RegisterPatientInput = z.infer<typeof patientRegistrationSchema>;

export const receptionistListQuerySchema = z.object({
 _count: z.coerce.number().int().positive().max(100).optional(),
 patientId: z.string().optional(),
 practitionerId: z.string().optional(),
 status: z.string().optional(),
 date: z.string().optional(),
});
export type ReceptionistListQuery = z.infer<typeof receptionistListQuerySchema>;

type AppointmentListResult = ListResult<FhirAppointment>;

export class ReceptionistService {
 static listAppointments = async (
  query: ReceptionistListQuery,
  ctx: MedplumContext,
 ): Promise<Result<AppointmentListResult>> => {
  try {
   const params: Record<string, string | number | boolean | undefined> = {
    _count: query._count,
   };
   if (query.patientId) params.patient = query.patientId;
   if (query.practitionerId) params.practitioner = query.practitionerId;
   if (query.status) params.status = query.status;
   if (query.date) params.date = query.date;

   const appointments = await ctx.client.searchResources("Appointment", params);
   return [
    {
     total: appointments.bundle.total ?? appointments.length,
     items: appointments,
    },
    null,
   ];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getAppointment = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirAppointment>> => {
  try {
   const appointment = await ctx.client.readResource("Appointment", id);
   return [appointment, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createAppointment = async (
  input: CreateAppointmentInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirAppointment>> => {
  try {
   // Link patient to clinic before creating appointment
   if (ctx.organizationId) {
    const [, linkErr] = await medplumService.linkPatientToClinic(
     input.patientId,
     ctx.organizationId,
    );
    if (linkErr) return [null, linkErr];
   }

   const created = await ctx.client.createResource<FhirAppointment>(
    ctx.withTenant(
     buildAppointmentResource(input) as unknown as FhirAppointment,
    ),
   );
   if (!created.id) {
    return [null, APIError.medplum("Medplum did not return an appointment id")];
   }
   return [created, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static updateAppointment = async (
  id: string,
  input: CreateAppointmentInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirAppointment>> => {
  try {
   const existing = await ctx.client.readResource("Appointment", id);
   const updated = await ctx.client.updateResource<FhirAppointment>({
    ...(buildAppointmentResource(input) as unknown as FhirAppointment),
    id,
    meta: {
     ...existing.meta,
     accounts: existing.meta?.accounts,
    },
   });
   return [updated, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static cancelAppointment = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirAppointment>> => {
  try {
   const appointment = await ctx.client.readResource("Appointment", id);
   const updated = await ctx.client.updateResource<FhirAppointment>({
    ...appointment,
    id,
    status: "cancelled",
    meta: {
     ...appointment.meta,
     accounts: appointment.meta?.accounts,
    },
   });
   return [updated, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static registerPatient = async (
  input: RegisterPatientInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirPatient>> => {
  try {
   const created = await ctx.client.createResource<FhirPatient>({
    resourceType: "Patient",
    active: true,
    name: [
     {
      use: "official",
      family: input.lastName,
      given: [input.firstName],
     },
    ],
    birthDate: input.birthDate,
    gender: input.gender,
    telecom: [
     ...(input.phone
      ? [{ system: "phone" as const, value: input.phone, use: "home" as const }]
      : []),
     ...(input.email
      ? [{ system: "email" as const, value: input.email, use: "home" as const }]
      : []),
    ],
    address: input.address
     ? [
        {
         use: "home" as const,
         line: input.address.line,
         city: input.address.city,
         state: input.address.state,
         postalCode: input.address.postalCode,
         country: input.address.country,
        },
       ]
     : undefined,
   });
   return [created, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static checkInPatient = async (
  appointmentId: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirAppointment>> => {
  try {
   const appointment = await ctx.client.readResource(
    "Appointment",
    appointmentId,
   );
   const updated = await ctx.client.updateResource<FhirAppointment>({
    ...appointment,
    id: appointmentId,
    status: "arrived",
    meta: {
     ...appointment.meta,
     accounts: appointment.meta?.accounts,
    },
   });
   return [updated, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getPatientAppointments = async (
  patientId: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirAppointment[]>> => {
  try {
   const appointments = await fetchPatientAppointments(patientId, ctx);
   return [appointments, null];
  } catch (e) {
   return [null, asError(e, "getPatientAppointments")];
  }
 };
}
