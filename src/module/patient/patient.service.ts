/** @format */

import type { MedplumContext } from "@medplum";

import { calcAge } from "@shared/util/fhir-mapper.ts";
import * as APIError from "@error/APIError.ts";
import {
 buildPatientResource,
 GENDER_MAP,
 mapPatient,
 MappedPatient,
} from "./helper.ts";
import {
 contactSchema,
 fhirListQuerySchema,
 genderSchema,
 nameSchema,
} from "@shared/schemas/common.ts";
import { medplumService } from "@module/medplum/medplum.service.ts";
import { resolveClinicOrganizationId } from "@module/medplum/tenant.ts";
import type { FhirPatient } from "@shared/types/fhir.ts";
import type { ListResult, Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { z } from "zod";

export const patientListQuerySchema = fhirListQuerySchema.extend({
 gender: genderSchema.optional(),
});
export type PatientListQuery = z.infer<typeof patientListQuerySchema>;

export const patientBodySchema = nameSchema.merge(contactSchema).extend({
 birthDate: z.string().min(1),
 gender: genderSchema,
 address: z.string().min(1).trim(),
 street: z.string().min(1).trim(),
 city: z.string().min(1).trim(),
 state: z.string().min(1).trim(),
 postalCode: z.string().min(1).trim(),
 countryCode: z.string().min(1).trim(),
});

export const updatePatientSchema = patientBodySchema.partial();
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
export type CreatePatientInput = z.infer<typeof patientBodySchema>;

export type PatientListResult = ListResult<MappedPatient>;

export class PatientService {
 static list = async (
  query: PatientListQuery,
  ctx: MedplumContext,
 ): Promise<Result<PatientListResult>> => {
  try {
   const params: Record<string, any> = {};
   params._count = query._count;

   if (query.family) params.family = query.family;
   if (query.given) params.given = query.given;
   if (query.gender) params.gender = query.gender;
   if (query.search) params._content = query.search;

   const patients = await ctx.client.searchResources("Patient", params);
   const items = patients.map(mapPatient);
   const total = patients.bundle.total || items.length;

   return [{ total, items }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static get = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedPatient>> => {
  try {
   const patient = await ctx.client.readResource("Patient", id);
   return [mapPatient(patient), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static create = async (
  input: CreatePatientInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedPatient>> => {
  try {
   const resource = buildPatientResource(input) as unknown as FhirPatient;
   const organizationReference = ctx.organizationReference;
   const created = await ctx.client.createResource<FhirPatient>(
    ctx.withTenant({
     ...resource,
     ...(organizationReference
      ? { managingOrganization: { reference: organizationReference } }
      : {}),
    }),
   );
   if (!created.id) {
    return [null, APIError.medplum("Medplum did not return a patient id")];
   }
   return [mapPatient(created), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static update = async (
  id: string,
  input: UpdatePatientInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedPatient>> => {
  try {
   const existing = await ctx.client.readResource("Patient", id);
   const merged: FhirPatient = { ...existing, id };

   if (
    input.fname !== undefined ||
    input.mname !== undefined ||
    input.lname !== undefined
   ) {
    const name = existing.name?.[0] ?? { use: "official" };
    merged.name = [
     {
      ...name,
      family: input.lname ?? name.family,
      given: [
       input.fname ?? name.given?.[0],
       input.mname ?? name.given?.[1],
      ].filter((n): n is string => Boolean(n)),
     },
    ];
   }

   if (input.gender !== undefined) {
    merged.gender = (GENDER_MAP[input.gender.toLowerCase()] ??
     "unknown") as FhirPatient["gender"];
   }

   if (input.birthDate !== undefined) merged.birthDate = input.birthDate;

   if (input.email !== undefined || input.phone !== undefined) {
    const telecom = [...(existing.telecom ?? [])];
    const setTelecom = (system: "email" | "phone", value?: string) => {
     if (value === undefined) return;
     const index = telecom.findIndex((t) => t.system === system);
     if (index >= 0) telecom[index] = { ...telecom[index], value };
     else telecom.push({ system, value, use: "home" });
    };
    setTelecom("email", input.email);
    setTelecom("phone", input.phone);
    merged.telecom = telecom;
   }

   if (
    input.street !== undefined ||
    input.city !== undefined ||
    input.state !== undefined ||
    input.postalCode !== undefined ||
    input.countryCode !== undefined
   ) {
    const current = existing.address?.[0] ?? { use: "home" as const };
    merged.address = [
     {
      ...current,
      line:
       input.street !== undefined
        ? input.street
          ? [input.street]
          : undefined
        : current.line,
      city: input.city ?? current.city,
      state: input.state ?? current.state,
      postalCode: input.postalCode ?? current.postalCode,
      country: input.countryCode ?? current.country,
     },
    ];
   }

   const updated = await ctx.client.updateResource<FhirPatient>(merged);
   return [mapPatient(updated), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static age = (birthDate: string): number => calcAge(birthDate);

 static enrollPatientToClinic = async (
  patientId: string,
  clinicId: string,
 ): Promise<Result<void>> => {
  try {
   const organizationId = await resolveClinicOrganizationId(clinicId);
   if (!organizationId) {
    return [null, APIError.notFound("Clinic not found")];
   }
   return medplumService.linkPatientToClinic(patientId, organizationId);
  } catch (e) {
   return [null, asError(e, "enrollPatientToClinic")];
  }
 };
}
