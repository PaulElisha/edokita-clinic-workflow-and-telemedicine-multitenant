/** @format */

import type { MedplumContext } from "@medplum";

import * as APIError from "@shared/error/APIError.ts";
import {
 buildMedicationRequestResource,
 buildMedicationDispenseResource,
 buildTaskResource,
 fetchMedicationRequests,
 fetchMedicationDispenses,
} from "@module/pharmacist/helper.ts";
import type {
 FhirMedicationRequest,
 FhirMedicationDispense,
 FhirTask,
} from "@shared/types/fhir.ts";
import type { ListResult, Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { z } from "zod";

export const medicationRequestBodySchema = z.object({
 patientId: z.string().min(1),
 practitionerId: z.string().optional(),
 medicationCode: z.string().min(1),
 medicationDisplay: z.string().optional(),
 dosageInstruction: z
  .array(
   z.object({
    text: z.string().optional(),
    timing: z
     .object({
      repeat: z
       .object({
        frequency: z.coerce.number().optional(),
        period: z.coerce.number().optional(),
        periodUnit: z.enum(["d", "s", "h", "min", "wk", "mo", "a"]).optional(),
       })
       .optional(),
     })
     .optional(),
    route: z
     .object({
      coding: z.array(
       z.object({
        system: z.string(),
        code: z.string(),
        display: z.string().optional(),
       }),
      ),
     })
     .optional(),
    doseQuantity: z
     .object({
      value: z.number(),
      unit: z.string(),
      system: z.string().optional(),
      code: z.string().optional(),
     })
     .optional(),
   }),
  )
  .optional(),
 status: z
  .enum([
   "draft",
   "active",
   "on-hold",
   "cancelled",
   "completed",
   "entered-in-error",
   "stopped",
   "unknown",
  ])
  .optional(),
 intent: z
  .enum([
   "proposal",
   "plan",
   "order",
   "original-order",
   "reflex-order",
   "filler-order",
   "instance-order",
   "option",
  ])
  .optional(),
 priority: z.enum(["routine", "urgent", "asap", "stat"]).optional(),
 authoredOn: z.string().optional(),
 note: z.string().optional(),
});
export type CreateMedicationRequestInput = z.infer<
 typeof medicationRequestBodySchema
>;

export const medicationDispenseBodySchema = z.object({
 patientId: z.string().min(1),
 practitionerId: z.string().optional(),
 medicationRequestId: z.string().optional(),
 medicationCode: z.string().min(1),
 medicationDisplay: z.string().optional(),
 quantity: z
  .object({
   value: z.number(),
   unit: z.string(),
   system: z.string().optional(),
   code: z.string().optional(),
  })
  .optional(),
 daysSupply: z.coerce.number().int().positive().optional(),
 status: z
  .enum([
   "preparation",
   "in-progress",
   "cancelled",
   "on-hold",
   "completed",
   "entered-in-error",
   "stopped",
   "declined",
   "unknown",
  ])
  .optional(),
 whenPrepared: z.string().optional(),
 whenHandedOver: z.string().optional(),
 dosageInstruction: z
  .array(
   z.object({
    text: z.string().optional(),
    timing: z
     .object({
      repeat: z
       .object({
        frequency: z.coerce.number().optional(),
        period: z.coerce.number().optional(),
        periodUnit: z.enum(["d", "s", "h", "min", "wk", "mo", "a"]).optional(),
       })
       .optional(),
     })
     .optional(),
    route: z
     .object({
      coding: z.array(
       z.object({
        system: z.string(),
        code: z.string(),
        display: z.string().optional(),
       }),
      ),
     })
     .optional(),
    doseQuantity: z
     .object({
      value: z.number(),
      unit: z.string(),
      system: z.string().optional(),
      code: z.string().optional(),
     })
     .optional(),
   }),
  )
  .optional(),
 note: z.string().optional(),
});
export type CreateMedicationDispenseInput = z.infer<
 typeof medicationDispenseBodySchema
>;

export const taskBodySchema = z.object({
 patientId: z.string().min(1),
 ownerId: z.string().optional(),
 focusId: z.string().optional(),
 code: z.string().min(1),
 status: z
  .enum([
   "draft",
   "requested",
   "received",
   "accepted",
   "rejected",
   "ready",
   "cancelled",
   "in-progress",
   "on-hold",
   "failed",
   "completed",
   "entered-in-error",
  ])
  .optional(),
 priority: z.enum(["routine", "urgent", "asap", "stat"]).optional(),
 intent: z
  .enum([
   "unknown",
   "proposal",
   "plan",
   "order",
   "original-order",
   "reflex-order",
   "filler-order",
   "instance-order",
   "option",
  ])
  .optional(),
 description: z.string().optional(),
 input: z
  .array(
   z.object({
    type: z.string(),
    valueReference: z
     .object({
      reference: z.string(),
     })
     .optional(),
    valueString: z.string().optional(),
   }),
  )
  .optional(),
 output: z
  .array(
   z.object({
    type: z.string(),
    valueReference: z
     .object({
      reference: z.string(),
     })
     .optional(),
    valueString: z.string().optional(),
   }),
  )
  .optional(),
});
export type CreateTaskInput = z.infer<typeof taskBodySchema>;

export const pharmacistListQuerySchema = z.object({
 _count: z.coerce.number().int().positive().max(100).optional(),
 patientId: z.string().optional(),
 practitionerId: z.string().optional(),
 ownerId: z.string().optional(),
 status: z.string().optional(),
 code: z.string().optional(),
});
export type PharmacistListQuery = z.infer<typeof pharmacistListQuerySchema>;

type MedicationRequestListResult = ListResult<FhirMedicationRequest>;
type MedicationDispenseListResult = ListResult<FhirMedicationDispense>;
type TaskListResult = ListResult<FhirTask>;

export class PharmacistService {
 static listMedicationRequests = async (
  query: PharmacistListQuery,
  ctx: MedplumContext,
 ): Promise<Result<MedicationRequestListResult>> => {
  try {
   const params: Record<string, string | number | boolean | undefined> = {
    _count: query._count,
   };
   if (query.patientId) params.patient = query.patientId;
   if (query.practitionerId) params.requester = query.practitionerId;
   if (query.status) params.status = query.status;
   if (query.code) params.code = query.code;

   const requests = await ctx.client.searchResources(
    "MedicationRequest",
    params,
   );
   return [
    { total: requests.bundle.total ?? requests.length, items: requests },
    null,
   ];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getMedicationRequest = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationRequest>> => {
  try {
   const request = await ctx.client.readResource("MedicationRequest", id);
   return [request, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createMedicationRequest = async (
  input: CreateMedicationRequestInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationRequest>> => {
  try {
   const created = await ctx.client.createResource<FhirMedicationRequest>(
    ctx.withTenant(
     buildMedicationRequestResource(input) as unknown as FhirMedicationRequest,
    ),
   );
   if (!created.id) {
    return [
     null,
     APIError.medplum("Medplum did not return a medication request id"),
    ];
   }
   return [created, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static listMedicationDispenses = async (
  query: PharmacistListQuery,
  ctx: MedplumContext,
 ): Promise<Result<MedicationDispenseListResult>> => {
  try {
   const params: Record<string, string | number | boolean | undefined> = {
    _count: query._count,
   };
   if (query.patientId) params.patient = query.patientId;
   if (query.practitionerId) params.performer = query.practitionerId;
   if (query.status) params.status = query.status;

   const dispenses = await ctx.client.searchResources(
    "MedicationDispense",
    params,
   );
   return [
    { total: dispenses.bundle.total ?? dispenses.length, items: dispenses },
    null,
   ];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getMedicationDispense = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationDispense>> => {
  try {
   const dispense = await ctx.client.readResource("MedicationDispense", id);
   return [dispense, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createMedicationDispense = async (
  input: CreateMedicationDispenseInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationDispense>> => {
  try {
   const created = await ctx.client.createResource<FhirMedicationDispense>(
    buildMedicationDispenseResource(input) as unknown as FhirMedicationDispense,
   );
   if (!created.id) {
    return [
     null,
     APIError.medplum("Medplum did not return a medication dispense id"),
    ];
   }
   return [created, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static listTasks = async (
  query: PharmacistListQuery,
  ctx: MedplumContext,
 ): Promise<Result<TaskListResult>> => {
  try {
   const params: Record<string, string | number | boolean | undefined> = {
    _count: query._count,
   };
   if (query.patientId) params.focus = query.patientId;
   if (query.ownerId) params.owner = query.ownerId;
   if (query.status) params.status = query.status;
   if (query.code) params.code = query.code;

   const tasks = await ctx.client.searchResources("Task", params);
   return [{ total: tasks.bundle.total ?? tasks.length, items: tasks }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getTask = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirTask>> => {
  try {
   const task = await ctx.client.readResource("Task", id);
   return [task, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createTask = async (
  input: CreateTaskInput,
  ctx: MedplumContext,
 ): Promise<Result<FhirTask>> => {
  try {
   const created = await ctx.client.createResource<FhirTask>(
    buildTaskResource(input) as unknown as FhirTask,
   );
   if (!created.id) {
    return [null, APIError.medplum("Medplum did not return a task id")];
   }
   return [created, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static completeTask = async (
  id: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirTask>> => {
  try {
   const task = await ctx.client.readResource("Task", id);
   const updated = await ctx.client.updateResource<FhirTask>({
    ...task,
    id,
    status: "completed",
   });
   return [updated, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getPatientMedicationRequests = async (
  patientId: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationRequest[]>> => {
  try {
   const requests = await fetchMedicationRequests(patientId, ctx);
   return [requests, null];
  } catch (e) {
   return [null, asError(e, "getPatientMedicationRequests")];
  }
 };

 static getPatientMedicationDispenses = async (
  patientId: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirMedicationDispense[]>> => {
  try {
   const dispenses = await fetchMedicationDispenses(patientId, ctx);
   return [dispenses, null];
  } catch (e) {
   return [null, asError(e, "getPatientMedicationDispenses")];
  }
 };
}
