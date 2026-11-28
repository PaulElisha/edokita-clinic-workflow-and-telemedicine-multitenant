/** @format */

import { type MedplumContext, withTenantAccount } from "@medplum";
import { z } from "zod";
import { Transactional } from "@db/transaction.ts";
import type { AuthUser } from "@module/user/helper.ts";
import {
 findUserByPatientId,
 findUserByPractitionerId,
} from "@module/user/helper.ts";
import { recordEmrAuthor, recordEmrAuthors } from "@module/emr/helper.ts";
import { notify } from "@module/notification/helper.ts";
import * as APIError from "@error/APIError.ts";
import type { ListResult, Result } from "@shared/types.ts";
import type {
 FhirDiagnosticReport,
 FhirObservation,
 FhirServiceRequest,
 FhirSpecimen,
 FhirTask,
} from "@shared/types/fhir.ts";
import asError from "@shared/error/as-error.ts";
import { referenceId } from "@shared/util/fhir-mapper.ts";

export const labOrderListQuerySchema = z.object({
 patientId: z.string().optional(),
 doctorId: z.string().optional(),
 status: z.string().optional(),
});
export type LabOrderListQuery = z.infer<typeof labOrderListQuerySchema>;

export const labOrderBodySchema = z.object({
 patientId: z.string().min(1),
 orderCode: z.string().min(1),
 orderName: z.string().optional(),
 procedureType: z.string().optional(),
 encounterId: z.string().optional(),
 dateCollected: z.string().optional(),
 orderPriority: z.string().optional(),
 patientInstructions: z.string().optional(),
});
export type CreateLabOrderInput = z.infer<typeof labOrderBodySchema>;

export const labResultListQuerySchema = z.object({
 orderId: z.string().optional(),
 patientId: z.string().optional(),
 doctorId: z.string().optional(),
});
export type LabResultListQuery = z.infer<typeof labResultListQuerySchema>;

export const labResultParamSchema = z.object({
 resultId: z.string().min(1),
});
export type LabResultParam = z.infer<typeof labResultParamSchema>;

export const labResultBodySchema = z.object({
 orderId: z.union([z.string(), z.number()]),
 reportStatus: z.string().optional(),
 dateReport: z.string().optional(),
 specimenNum: z.string().optional(),
 results: z
  .array(
   z.object({
    resultCode: z.string().min(1),
    resultText: z.string().optional(),
    result: z.union([z.string(), z.number()]).optional(),
    units: z.string().optional(),
    range: z.string().optional(),
    abnormal: z.string().optional(),
    resultStatus: z.string().optional(),
    comments: z.string().optional(),
    date: z.string().optional(),
   }),
  )
  .min(1),
});
export type CreateLabResultInput = z.infer<typeof labResultBodySchema>;

type LabOrderResult = ListResult<FhirServiceRequest>;
type LabResultListResult = ListResult<FhirDiagnosticReport>;

export interface LabResultView {
 report: FhirDiagnosticReport;
 results: FhirObservation[];
}

function servicePriority(
 value?: string,
): FhirServiceRequest["priority"] | undefined {
 switch (value) {
  case "routine":
  case "urgent":
  case "asap":
  case "stat":
   return value;
  default:
   return undefined;
 }
}

function reportStatus(value?: string): FhirDiagnosticReport["status"] {
 switch (value) {
  case "registered":
  case "partial":
  case "preliminary":
  case "amended":
  case "corrected":
  case "cancelled":
  case "entered-in-error":
  case "unknown":
   return value;
  default:
   return "final";
 }
}

function observationStatus(value?: string): FhirObservation["status"] {
 switch (value) {
  case "registered":
  case "preliminary":
  case "amended":
  case "corrected":
  case "cancelled":
  case "entered-in-error":
  case "unknown":
   return value;
  default:
   return "final";
 }
}

function interpretation(
 value?: string,
): FhirObservation["interpretation"] | undefined {
 if (!value) return undefined;
 const key = value.trim().toLowerCase();
 const code =
  key === "high" || key === "h"
   ? "H"
   : key === "low" || key === "l"
     ? "L"
     : key === "normal" || key === "n"
       ? "N"
       : undefined;
 if (code) {
  return [
   {
    coding: [
     {
      system:
       "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation",
      code,
     },
    ],
   },
  ];
 }
 return [{ text: value }];
}

function buildLabObservation(
 input: CreateLabResultInput["results"][number],
 patientId: string,
 order: FhirServiceRequest,
 fallbackDate: string,
 specimenId?: string,
): FhirObservation {
 const numeric =
  typeof input.result === "number"
   ? input.result
   : input.result !== undefined && input.result !== ""
     ? Number(input.result)
     : undefined;
 const quantity =
  numeric !== undefined && Number.isFinite(numeric)
   ? {
      value: numeric,
      unit: input.units,
      system: "http://unitsofmeasure.org",
      code: input.units,
     }
   : undefined;

 return {
  resourceType: "Observation",
  status: observationStatus(input.resultStatus),
  category: [
   {
    coding: [
     {
      system: "http://terminology.hl7.org/CodeSystem/observation-category",
      code: "laboratory",
      display: "Laboratory",
     },
    ],
    text: "laboratory",
   },
  ],
  code: {
   text: input.resultText ?? input.resultCode,
   coding: [{ code: input.resultCode }],
  },
  subject: { reference: `Patient/${patientId}` },
  encounter: order.encounter,
  specimen: specimenId ? { reference: `Specimen/${specimenId}` } : undefined,
  effectiveDateTime: input.date ?? fallbackDate,
  ...(quantity
   ? { valueQuantity: quantity }
   : input.result !== undefined
     ? { valueString: String(input.result) }
     : {}),
  referenceRange: input.range ? [{ text: input.range }] : undefined,
  interpretation: interpretation(input.abnormal),
  note: input.comments ? [{ text: input.comments }] : undefined,
 };
}

async function fetchReportObservations(
 report: FhirDiagnosticReport,
 ctx: MedplumContext,
): Promise<FhirObservation[]> {
 const results = await Promise.all(
  (report.result ?? []).map(async (ref) => {
   const id = ref.reference?.split("/")[1];
   if (!id) return undefined;
   try {
    return await ctx.client.readResource("Observation", id);
   } catch {
    return undefined;
   }
  }),
 );
 return results.filter((r) => r !== undefined);
}

async function patientOrganizationReference(
 patientId: string,
 ctx: MedplumContext,
): Promise<string | undefined> {
 try {
  const patient = await ctx.client.readResource("Patient", patientId);
  return patient.managingOrganization?.reference;
 } catch {
  return undefined;
 }
}

export class LabService {
 static listOrders = async (
  query: LabOrderListQuery,
  user: AuthUser,
  ctx: MedplumContext,
 ): Promise<Result<LabOrderResult>> => {
   try {
   const patientId = user.medplum.patientId ?? query.patientId;
   const params: Record<string, string | number | undefined> = {
    _count: 100,
   };
   if (patientId) params.subject = `Patient/${patientId}`;
   if (query.status) params.status = query.status;

   const providerId = user.medplum.patientId
    ? undefined
    : (query.doctorId ?? user.medplum.practitionerId);
   if (providerId) params.requester = `Practitioner/${providerId}`;

   const items = await ctx.client.searchResources("ServiceRequest", params);
   return [{ total: items.bundle.total ?? items.length, items }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 @Transactional()
 static async createOrder(
  input: CreateLabOrderInput,
  user: AuthUser,
  ctx: MedplumContext,
 ): Promise<Result<FhirServiceRequest>> {
   try {
   const patientId = user.medplum.patientId ?? input.patientId;
   const created = await ctx.client.createResource<FhirServiceRequest>(
    ctx.withTenant({
     resourceType: "ServiceRequest",
     status: "active",
     intent: "order",
     subject: { reference: `Patient/${patientId}` },
     code: {
      text: input.orderName ?? input.orderCode,
      coding: [{ code: input.orderCode }],
     },
     category: [
      {
       coding: [
        {
         system: "http://snomed.info/sct",
         code: "108252007",
         display: "Laboratory procedure",
        },
       ],
       ...(input.procedureType ? { text: input.procedureType } : {}),
      },
     ],
     encounter: input.encounterId
      ? { reference: `Encounter/${input.encounterId}` }
      : undefined,
     occurrenceDateTime: input.dateCollected,
     priority: servicePriority(input.orderPriority),
     patientInstruction: input.patientInstructions,
     authoredOn: new Date().toISOString(),
     requester: user.medplum.practitionerId
      ? { reference: `Practitioner/${user.medplum.practitionerId}` }
      : undefined,
    }),
   );

   if (created.id) {
    await recordEmrAuthor(patientId, "lab_order", created.id, user.id);
   }
   return [created, null];
  } catch (e) {
   return [null, asError(e)];
  }
 }

 static listResults = async (
  query: LabResultListQuery,
  user: AuthUser,
  ctx: MedplumContext,
 ): Promise<Result<LabResultListResult>> => {
   try {
   const patientId = user.medplum.patientId ?? query.patientId;
   const providerId = user.medplum.patientId
    ? undefined
    : (query.doctorId ?? user.medplum.practitionerId);

   if (!query.orderId && !patientId && !providerId) {
    return [
     null,
     APIError.badRequest("orderId, patientId or doctorId is required"),
    ];
   }

   if (providerId && !patientId && !query.orderId) {
    const orders = await ctx.client.searchResources("ServiceRequest", {
     requester: `Practitioner/${providerId}`,
     _count: 100,
    });
    const reports = await Promise.all(
     orders
      .map((order) => order.id)
      .filter((id): id is string => Boolean(id))
      .map((id) =>
       ctx.client.searchResources("DiagnosticReport", {
        basedOn: `ServiceRequest/${id}`,
        _count: 100,
       }),
      ),
    );
    const byId = new Map<string, FhirDiagnosticReport>();
    for (const report of reports.flat()) {
     if (report.id) byId.set(report.id, report);
    }
    const items = [...byId.values()];
    return [{ total: items.length, items }, null];
   }

   const params: Record<string, string | number | undefined> = {
    _count: 100,
   };
   if (query.orderId) params.basedOn = `ServiceRequest/${query.orderId}`;
   if (patientId) params.subject = `Patient/${patientId}`;

   const items = await ctx.client.searchResources("DiagnosticReport", params);
   return [{ total: items.bundle.total ?? items.length, items }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static getResult = async (
  resultId: string,
  user: AuthUser,
  ctx: MedplumContext,
 ): Promise<Result<LabResultView>> => {
   try {
   const report = await ctx.client.readResource("DiagnosticReport", resultId);
   const patientId = user.medplum.patientId ?? undefined;
   if (patientId && referenceId(report.subject) !== patientId) {
    return [null, APIError.notFound("Lab result not found")];
   }
   const results = await fetchReportObservations(report, ctx);
   return [{ report, results }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static reviewResult = async (
  resultId: string,
  user: AuthUser,
  ctx: MedplumContext,
 ): Promise<Result<FhirTask>> => {
   try {
   const practitionerId = user.medplum.practitionerId;
   if (!practitionerId) {
    return [null, APIError.forbidden("Only practitioners can review results")];
   }

const report = await ctx.client.readResource("DiagnosticReport", resultId);
    const patientId = user.medplum.patientId;
    if (patientId && referenceId(report.subject) !== patientId) {
      return [null, APIError.notFound("Lab result not found")];
    }

    const params: Record<string, string | number> = {
      focus: `DiagnosticReport/${resultId}`,
      _count: 5,
    };
    if (!(user.accountType === "staff" && user.activeStaff?.staffRole === "admin")) {
      params.owner = `Practitioner/${practitionerId}`;
    }

   const tasks = await ctx.client.searchResources("Task", params);
   const task =
    tasks.find(
     (item) => item.status === "requested" || item.status === "in-progress",
    ) ??
    tasks.find(
     (item) =>
      item.status !== "cancelled" && item.status !== "entered-in-error",
    );
   if (!task?.id) {
    return [null, APIError.notFound("Lab review task not found")];
   }

   if (task.status === "completed") {
    return [task, null];
   }

   const updated = await ctx.client.updateResource<FhirTask>({
    ...task,
    status: "completed",
    lastModified: new Date().toISOString(),
   });
   return [updated, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 @Transactional()
 static async createResult(
  input: CreateLabResultInput,
  user: AuthUser,
  ctx: MedplumContext,
 ): Promise<Result<LabResultView>> {
   try {
   const orderId = String(input.orderId);
   const order = await ctx.client.readResource("ServiceRequest", orderId);
   const patientId = referenceId(order.subject);
   if (!patientId) {
    return [null, APIError.badRequest("Lab order has no patient")];
   }

   const tenantReference =
    order.meta?.accounts?.find((account) => account.reference)?.reference ??
    (await patientOrganizationReference(patientId, ctx)) ??
    ctx.organizationReference;

   const dateReport = input.dateReport ?? new Date().toISOString();
   const specimen = input.specimenNum
    ? await ctx.client.createResource<FhirSpecimen>(
       withTenantAccount(
        {
         resourceType: "Specimen",
         status: "available",
         subject: { reference: `Patient/${patientId}` },
         type: order.code,
         request: order.id
          ? [{ reference: `ServiceRequest/${order.id}` }]
          : undefined,
         accessionIdentifier: { value: input.specimenNum },
         receivedTime: dateReport,
        },
        tenantReference,
       ),
      )
    : undefined;

   const results = await Promise.all(
    input.results.map((result) =>
     ctx.client.createResource<FhirObservation>(
      withTenantAccount(
       buildLabObservation(
        result,
        patientId,
        order,
        dateReport,
        specimen?.id,
       ),
       tenantReference,
      ),
     ),
    ),
   );

   const report = await ctx.client.createResource<FhirDiagnosticReport>(
    withTenantAccount({
     resourceType: "DiagnosticReport",
     status: reportStatus(input.reportStatus),
     category: [
      {
       coding: [
        {
         system: "http://terminology.hl7.org/CodeSystem/v2-0074",
         code: "LAB",
         display: "Laboratory",
        },
       ],
      },
     ],
     code: order.code ?? { text: "Laboratory result" },
     subject: { reference: `Patient/${patientId}` },
     basedOn: order.id
      ? [{ reference: `ServiceRequest/${order.id}` }]
      : undefined,
     encounter: order.encounter,
     effectiveDateTime: dateReport,
     issued: new Date().toISOString(),
     specimen: specimen?.id
      ? [{ reference: `Specimen/${specimen.id}` }]
      : undefined,
     result: results
      .map((r) => (r.id ? { reference: `Observation/${r.id}` } : undefined))
      .filter((r): r is { reference: string } => Boolean(r)),
     performer: user.medplum.practitionerId
      ? [{ reference: `Practitioner/${user.medplum.practitionerId}` }]
      : undefined,
     resultsInterpreter: order.requester?.reference
      ? [{ reference: order.requester.reference }]
      : undefined,
    }, tenantReference),
   );

   if (
    report.id &&
    order.requester?.reference &&
    ["final", "amended", "corrected"].includes(report.status)
   ) {
    await ctx.client.createResource<FhirTask>(
     withTenantAccount({
      resourceType: "Task",
      status: "requested",
      intent: "order",
      code: { text: "Review Lab Result" },
      owner: { reference: order.requester.reference },
      for: { reference: `Patient/${patientId}` },
      focus: { reference: `DiagnosticReport/${report.id}` },
      basedOn: order.id
       ? [{ reference: `ServiceRequest/${order.id}` }]
       : undefined,
      authoredOn: new Date().toISOString(),
      requester: user.medplum.practitionerId
       ? { reference: `Practitioner/${user.medplum.practitionerId}` }
       : undefined,
     }, tenantReference),
    );
   }

   await recordEmrAuthors(
    patientId,
    user.id,
    results
     .map((r) => r.id)
     .filter((id): id is string => Boolean(id))
     .map((resourceId) => ({
      resourceType: "lab_result" as const,
      resourceId,
     })),
   );

   const providerId = referenceId(order.requester);
   if (providerId) {
    const [[doctor], [patient]] = await Promise.all([
     findUserByPractitionerId(providerId),
     findUserByPatientId(patientId),
    ]);
    if (doctor) {
     const who = patient
      ? `${patient.firstName ?? ""} ${patient.lastName ?? ""}`.trim()
      : "a patient";
     await notify(doctor.id, {
      type: "lab_result",
      title: "Lab results available",
      body: `Lab results for ${who || "a patient"} are ready to review.`,
      data: { patientId, orderId },
     });
    }
   }

   return [{ report, results }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 }
}

