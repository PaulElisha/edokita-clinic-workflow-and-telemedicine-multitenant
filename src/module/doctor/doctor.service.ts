/** @format */

import type { MedplumContext } from "@medplum";

import {
 mapPractitioner,
 type MappedPractitioner,
} from "@shared/util/fhir-mapper.ts";
import { mapPatient } from "@module/patient/helper.ts";
import * as APIError from "@error/APIError.ts";
import {
 applyPractitionerProfile,
 buildDoctorResource,
 fetchPractitionerProfiles,
} from "@module/doctor/helper.ts";
import {
 contactSchema,
 fhirListQuerySchema,
 nameSchema,
} from "@shared/schemas/common.ts";
import type { FhirPatient, FhirPractitioner } from "@shared/types/fhir.ts";
import type { ListResult, Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { findConnectedPatientIds } from "@module/doctor/helper.ts";
import type { PatientListResult } from "@module/patient/patient.service.ts";
import { chunk } from "@shared/util/array.ts";
import { z } from "zod";

const PATIENT_ID_CHUNK = 50;

export const doctorListQuerySchema = fhirListQuerySchema.extend({
 active: z.enum(["true", "false"]).optional(),
});
export type DoctorListQuery = z.infer<typeof doctorListQuerySchema>;

const doctorAddressSchema = z.object({
 street: z.string().optional(),
 street2: z.string().optional(),
 city: z.string().optional(),
 state: z.string().optional(),
 zip: z.string().optional(),
 country: z.string().optional(),
});

export const doctorBodySchema = nameSchema.merge(contactSchema).extend({
 suffix: z.string().optional(),
 title: z.string().optional(),
 specialty: z.string().optional(),
 physicianType: z.string().optional(),
 npi: z.string().optional(),
 stateLicenseNumber: z.string().optional(),
 federalTaxId: z.string().optional(),
 mobile: z.string().optional(),
 homePhone: z.string().optional(),
 fax: z.string().optional(),
 address: doctorAddressSchema.optional(),
 active: z.boolean().optional(),
});
export type CreateDoctorInput = z.infer<typeof doctorBodySchema>;

type DoctorListResult = ListResult<MappedPractitioner>;

export class DoctorService {
 static list = async (
  query: DoctorListQuery,
  ctx: MedplumContext,
 ): Promise<Result<DoctorListResult>> => {
  try {
   const params: Record<string, string | number | boolean | undefined> = {
    _count: query._count,
   };
   if (query.family) params.family = query.family;
   if (query.given) params.given = query.given;
   if (query.active !== undefined) params.active = query.active === "true";
   if (query.search) params._content = query.search;

   const practitioners = await ctx.client.searchResources(
    "Practitioner",
    params,
   );
   const profiles = await fetchPractitionerProfiles();
   const items = practitioners
    .map(mapPractitioner)
    .map((p) => applyPractitionerProfile(p, profiles));

   return [{ total: practitioners.bundle.total ?? items.length, items }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static get = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedPractitioner>> => {
  try {
   const doctor = await ctx.client.readResource("Practitioner", id);
   const profiles = await fetchPractitionerProfiles();
   return [applyPractitionerProfile(mapPractitioner(doctor), profiles), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static create = async (
  input: CreateDoctorInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedPractitioner>> => {
  try {
   const created = await ctx.client.createResource<FhirPractitioner>(
    buildDoctorResource(input) as unknown as FhirPractitioner,
   );
   if (!created.id) {
    return [null, APIError.medplum("Medplum did not return a practitioner id")];
   }
   const profiles = await fetchPractitionerProfiles();
   return [applyPractitionerProfile(mapPractitioner(created), profiles), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static update = async (
  id: string,
  input: CreateDoctorInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedPractitioner>> => {
  try {
   const updated = await ctx.client.updateResource<FhirPractitioner>({
    ...(buildDoctorResource(input) as unknown as FhirPractitioner),
    id,
   });
   const profiles = await fetchPractitionerProfiles();
   return [applyPractitionerProfile(mapPractitioner(updated), profiles), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static myPatients = async (
  userId: string,
  ctx: MedplumContext,
 ): Promise<Result<PatientListResult>> => {
  try {
   const [ids, err] = await findConnectedPatientIds(userId, ctx);
   if (err || !ids) return [null, err];
   if (ids.length === 0) return [{ total: 0, items: [] }, null];

   const bundles = await Promise.all(
    chunk(ids, PATIENT_ID_CHUNK).map((group) =>
     ctx.client.searchResources("Patient", {
      _id: group.join(","),
      _count: group.length,
     }),
    ),
   );
   const items = bundles.flatMap((bundle) => bundle).map(mapPatient);
   return [{ total: items.length, items }, null];
  } catch (e) {
   return [null, asError(e, "myPatients")];
  }
 };
}
