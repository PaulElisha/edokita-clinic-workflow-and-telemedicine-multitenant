/** @format */

import type { MedplumContext } from "@medplum";

import * as APIError from "@shared/error/APIError.ts";
import {
 buildVitalsResource,
 fetchPatientVitals,
} from "@module/nurse/helper.ts";
import type { FhirObservation } from "@shared/types/fhir.ts";
import type { ListResult, Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { z } from "zod";

export const vitalsBodySchema = z.object({
 patientId: z.string().min(1),
 encounterId: z.string().optional(),
 category: z.string().optional(),
 code: z.string().min(1),
 valueQuantity: z.object({
  value: z.number(),
  unit: z.string(),
  system: z.string().optional(),
  code: z.string().optional(),
 }),
 effectiveDateTime: z.string().optional(),
 status: z.enum(["registered", "preliminary", "final", "amended"]).optional(),
});
export type CreateVitalsInput = z.infer<typeof vitalsBodySchema>;

export const nurseListQuerySchema = z.object({
 _count: z.coerce.number().int().positive().max(100).optional(),
 patientId: z.string().optional(),
 category: z.string().optional(),
 code: z.string().optional(),
 date: z.string().optional(),
});
export type NurseListQuery = z.infer<typeof nurseListQuerySchema>;

type VitalsListResult = ListResult<FhirObservation>;

export class NurseService {
 static listVitals = async (
  query: NurseListQuery,
  ctx: MedplumContext,
 ): Promise<Result<VitalsListResult>> => {
  try {
   const params: Record<string, string | number | boolean | undefined> = {
    _count: query._count,
   };
   if (query.patientId) params.patient = query.patientId;
   if (query.category) params.category = query.category;
   if (query.code) params.code = query.code;
   if (query.date) params.date = query.date;

   const vitals = await ctx.client.searchResources("Observation", params);
   return [
    { total: vitals.bundle.total ?? vitals.length, items: vitals },
    null,
   ];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getVitals = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirObservation>> => {
  try {
   const vitals = await ctx.client.readResource("Observation", id);
   return [vitals, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createVitals = async (
  input: CreateVitalsInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirObservation>> => {
  try {
   const created = await ctx.client.createResource<FhirObservation>(
    buildVitalsResource(input) as unknown as FhirObservation,
   );
   if (!created.id) {
    return [null, APIError.medplum("Medplum did not return an observation id")];
   }
   return [created, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static updateVitals = async (
  id: string,
  input: CreateVitalsInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirObservation>> => {
  try {
   const updated = await ctx.client.updateResource<FhirObservation>({
    ...(buildVitalsResource(input) as unknown as FhirObservation),
    id,
   });
   return [updated, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getPatientVitals = async (
  patientId: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirObservation[]>> => {
  try {
   const vitals = await fetchPatientVitals(patientId, ctx);
   return [vitals, null];
  } catch (e) {
   return [null, asError(e, "getPatientVitals")];
  }
 };
}
