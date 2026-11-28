/** @format */

import type { FhirServiceRequest, FhirDiagnosticReport, FhirSpecimen } from "@shared/types/fhir.ts";
import type { MedplumContext } from "@medplum";

export function buildServiceRequestResource(input: {
  patientId: string;
  practitionerId?: string;
  serviceType?: string;
  category?: string;
  code: string;
  reasonCode?: string;
  occurrenceDateTime?: string;
  priority?: "routine" | "urgent" | "asap" | "stat";
  bodySite?: string;
  specimenRequirement?: string;
  status?: "draft" | "active" | "on-hold" | "revoked" | "completed" | "entered-in-error" | "unknown";
  note?: string;
}): FhirServiceRequest {
  return {
    resourceType: "ServiceRequest",
    status: input.status || "active",
    intent: "order",
    category: input.category
      ? [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/service-type",
                code: input.category,
                display: input.category,
              },
            ],
          },
        ]
      : undefined,
    code: {
      coding: [
        {
          system: "http://loinc.org",
          code: input.code,
          display: input.code,
        },
      ],
    },
    subject: { reference: `Patient/${input.patientId}` },
    requester: input.practitionerId
      ? { reference: `Practitioner/${input.practitionerId}` }
      : undefined,
    occurrenceDateTime: input.occurrenceDateTime || new Date().toISOString(),
    priority: input.priority || "routine",
    bodySite: input.bodySite
      ? [
          {
            coding: [
              {
                system: "http://snomed.info/sct",
                code: input.bodySite,
                display: input.bodySite,
              },
            ],
          },
        ]
      : undefined,
    note: input.note
      ? [{ text: input.note }]
      : undefined,
  };
}

export function buildDiagnosticReportResource(input: {
  patientId: string;
  practitionerId?: string;
  serviceRequestId?: string;
  category?: string;
  code: string;
  status?: "registered" | "partial" | "preliminary" | "final" | "amended" | "corrected" | "appended" | "cancelled" | "entered-in-error" | "unknown";
  effectiveDateTime?: string;
  issued?: string;
  conclusion?: string;
  conclusionCode?: string[];
  presentedForm?: Array<{
    contentType: string;
    data: string;
    title?: string;
  }>;
}): FhirDiagnosticReport {
  return {
    resourceType: "DiagnosticReport",
    status: input.status || "final",
    category: input.category
      ? [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/v2-0074",
                code: input.category,
                display: input.category,
              },
            ],
          },
        ]
      : undefined,
    code: {
      coding: [
        {
          system: "http://loinc.org",
          code: input.code,
          display: input.code,
        },
      ],
    },
    subject: { reference: `Patient/${input.patientId}` },
    performer: input.practitionerId
      ? [{ reference: `Practitioner/${input.practitionerId}` }]
      : undefined,
    basedOn: input.serviceRequestId
      ? [{ reference: `ServiceRequest/${input.serviceRequestId}` }]
      : undefined,
    effectiveDateTime: input.effectiveDateTime || new Date().toISOString(),
    issued: input.issued || new Date().toISOString(),
    conclusion: input.conclusion,
    conclusionCode: input.conclusionCode?.map((code) => ({
      coding: [{ system: "http://snomed.info/sct", code }],
    })),
    presentedForm: input.presentedForm?.map((form) => ({
      contentType: form.contentType,
      data: form.data,
      title: form.title,
    })),
  };
}

export function buildSpecimenResource(input: {
  patientId: string;
  requestId?: string;
  type?: string;
  collection?: {
    collectorId?: string;
    collectedDateTime?: string;
    quantity?: number;
    method?: string;
    bodySite?: string;
  };
  status?: "available" | "unavailable" | "unsatisfactory" | "entered-in-error";
  note?: string;
}): FhirSpecimen {
  return {
    resourceType: "Specimen",
    status: input.status || "available",
    type: input.type
      ? {
          coding: [
            {
              system: "http://terminology.hl7.org/CodeSystem/v2-0487",
              code: input.type,
              display: input.type,
            },
          ],
        }
      : undefined,
    subject: { reference: `Patient/${input.patientId}` },
    request: input.requestId ? [{ reference: `ServiceRequest/${input.requestId}` }] : undefined,
    collection: input.collection
      ? {
          collector: input.collection.collectorId
            ? { reference: `Practitioner/${input.collection.collectorId}` }
            : undefined,
          collectedDateTime: input.collection.collectedDateTime || new Date().toISOString(),
          quantity: input.collection.quantity
            ? { value: input.collection.quantity, unit: "mL", system: "http://unitsofmeasure.org" }
            : undefined,
          method: input.collection.method
            ? {
                coding: [
                  {
                    system: "http://terminology.hl7.org/CodeSystem/v2-0488",
                    code: input.collection.method,
                    display: input.collection.method,
                  },
                ],
              }
            : undefined,
          bodySite: input.collection.bodySite
            ? {
                coding: [
                  {
                    system: "http://snomed.info/sct",
                    code: input.collection.bodySite,
                    display: input.collection.bodySite,
                  },
                ],
              }
            : undefined,
        }
      : undefined,
    note: input.note ? [{ text: input.note }] : undefined,
  };
}

export async function fetchLabOrders(
  patientId: string,
  ctx: MedplumContext,
): Promise<FhirServiceRequest[]> {
  const orders = await ctx.client.searchResources("ServiceRequest", {
    patient: patientId,
    category: "laboratory",
    _count: 100,
    _sort: "-authoredOn",
  });
  return orders;
}

export async function fetchDiagnosticReports(
  patientId: string,
  ctx: MedplumContext,
): Promise<FhirDiagnosticReport[]> {
  const reports = await ctx.client.searchResources("DiagnosticReport", {
    patient: patientId,
    _count: 100,
    _sort: "-issued",
  });
  return reports;
}