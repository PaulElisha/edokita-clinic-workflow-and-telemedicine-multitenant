/** @format */

import type { MedplumContext } from "@medplum";

import { z } from "zod";
import { resolveProviderId } from "@module/appointment/helper.ts";
import { countParam } from "@shared/schemas/common.ts";
import type { PublicUser } from "@module/user/helper.ts";
import * as APIError from "@error/APIError.ts";
import type { ListResult, Result } from "@shared/types.ts";
import type {
 FhirMedicationRequest,
 FhirTask,
} from "@shared/types/fhir.ts";
import asError from "@shared/error/as-error.ts";
import { buildPrescriptionResource } from "@module/prescription/helper.ts";
import { referenceId } from "@shared/util/fhir-mapper.ts";

export const prescriptionListQuerySchema = z.object({
 patientId: z.string().optional(),
 _count: countParam.default(100),
});
export type PrescriptionListQuery = z.infer<typeof prescriptionListQuerySchema>;

export const prescriptionBodySchema = z.object({
 patientId: z.string().min(1),
 providerId: z.string().min(1),
 drug: z.string().min(1),
 drugId: z.string().optional(),
 rxnormDrugcode: z.string().optional(),
 dosage: z.coerce.number().optional(),
 quantity: z.string().optional(),
 size: z.string().optional(),
 unit: z.string().optional(),
 route: z.string().optional(),
 interval: z.string().optional(),
 refills: z.coerce.number().int().optional(),
 perRefill: z.coerce.number().int().optional(),
 form: z.string().optional(),
 note: z.string().optional(),
 medication: z.string().optional(),
 substitute: z.string().optional(),
 startDate: z.string().optional(),
 endDate: z.string().optional(),
 diagnosis: z.string().optional(),
 encounter: z.string().optional(),
 pharmacistId: z.string().optional(),
 requestIntent: z.string().optional(),
 requestIntentTitle: z.string().optional(),
 usageCategory: z.string().optional(),
 usageCategoryTitle: z.string().optional(),
 drugDosageInstructions: z.string().optional(),
});
export type CreatePrescriptionInput = z.infer<typeof prescriptionBodySchema>;

type PrescriptionListResult = ListResult<FhirMedicationRequest>;

export class PrescriptionService {
 static list = async (
  query: PrescriptionListQuery,
  user: PublicUser,
  ctx: MedplumContext,
 ): Promise<Result<PrescriptionListResult>> => {
   try {
   const patientId = user.medplum.patientId ?? query.patientId;
   const params: Record<string, string | number | undefined> = {
    _count: query._count,
   };
   if (patientId) params.subject = `Patient/${patientId}`;

   const items = await ctx.client.searchResources("MedicationRequest", params);
   return [{ total: items.bundle.total ?? items.length, items }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static get = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationRequest>> => {
   try {
   const item = await ctx.client.readResource("MedicationRequest", id);
   return [item, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static create = async (
  input: CreatePrescriptionInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationRequest>> => {
   try {
   const [providerId, perr] = await resolveProviderId(input.providerId, ctx);
   if (perr || !providerId) return [null, perr];

   const created = await ctx.client.createResource<FhirMedicationRequest>(
    ctx.withTenant(buildPrescriptionResource(input, input.patientId, providerId)),
   );
   if (input.pharmacistId && created.id) {
    await ctx.client.createResource<FhirTask>(
     ctx.withTenant({
      resourceType: "Task",
      status: "requested",
      intent: "order",
      code: { text: "Dispense Medication" },
      for: { reference: `Patient/${input.patientId}` },
      focus: { reference: `MedicationRequest/${created.id}` },
      owner: { reference: `Practitioner/${input.pharmacistId}` },
      requester: { reference: `Practitioner/${providerId}` },
      authoredOn: new Date().toISOString(),
      restriction: {
       period: {
        end: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
       },
      },
     }),
    );
   }
   return [created, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static remove = async (
  id: string,
  patientUuid: string | undefined,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationRequest>> => {
   try {
   const existing = await ctx.client.readResource("MedicationRequest", id);
   if (
    patientUuid &&
    referenceId(existing.subject) !== patientUuid
   ) {
    return [null, APIError.notFound("Prescription not found")];
   }
   await ctx.client.deleteResource("MedicationRequest", id);
   return [existing, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };
}

