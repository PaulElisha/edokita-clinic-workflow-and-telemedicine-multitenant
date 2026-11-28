/** @format */

import type { MedicationRequest, MedicationDispense, Task } from "@medplum/fhirtypes";
import type { MedplumContext } from "@medplum";

type FhirMedicationRequest = MedicationRequest;
type FhirMedicationDispense = MedicationDispense;
type FhirTask = Task;

export function buildMedicationRequestResource(input: {
  patientId: string;
  practitionerId?: string;
  medicationCode: string;
  medicationDisplay?: string;
  dosageInstruction?: Array<{
    text?: string;
    timing?: {
      repeat?: {
        frequency?: number;
        period?: number;
        periodUnit?: "d" | "s" | "h" | "min" | "wk" | "mo" | "a";
      };
    };
    route?: {
      coding: Array<{
        system: string;
        code: string;
        display?: string;
      }>;
    };
    doseQuantity?: {
      value: number;
      unit: string;
      system?: string;
      code?: string;
    };
  }>;
  status?: "draft" | "active" | "on-hold" | "cancelled" | "completed" | "entered-in-error" | "stopped" | "unknown";
  intent?: "proposal" | "plan" | "order" | "original-order" | "reflex-order" | "filler-order" | "instance-order" | "option";
  priority?: "routine" | "urgent" | "asap" | "stat";
  authoredOn?: string;
  note?: string;
}): FhirMedicationRequest {
  return {
    resourceType: "MedicationRequest",
    status: input.status || "active",
    intent: input.intent || "order",
    medicationCodeableConcept: {
      coding: [
        {
          system: "http://www.nlm.nih.gov/research/umls/rxnorm",
          code: input.medicationCode,
          display: input.medicationDisplay || input.medicationCode,
        },
      ],
    },
    subject: { reference: `Patient/${input.patientId}` },
    requester: input.practitionerId
      ? { reference: `Practitioner/${input.practitionerId}` }
      : undefined,
    dosageInstruction: input.dosageInstruction?.map((dosage) => ({
      text: dosage.text,
      timing: dosage.timing?.repeat
        ? {
            repeat: {
              frequency: dosage.timing.repeat.frequency,
              period: dosage.timing.repeat.period,
              periodUnit: dosage.timing.repeat.periodUnit,
            },
          }
        : undefined,
      route: dosage.route,
      doseQuantity: dosage.doseQuantity
        ? {
            value: dosage.doseQuantity.value,
            unit: dosage.doseQuantity.unit,
            system: dosage.doseQuantity.system || "http://unitsofmeasure.org",
            code: dosage.doseQuantity.code || dosage.doseQuantity.unit,
          }
        : undefined,
    })),
    priority: input.priority || "routine",
    authoredOn: input.authoredOn || new Date().toISOString(),
    note: input.note ? [{ text: input.note }] : undefined,
  };
}

export function buildMedicationDispenseResource(input: {
  patientId: string;
  practitionerId?: string;
  medicationRequestId?: string;
  medicationCode: string;
  medicationDisplay?: string;
  quantity?: {
    value: number;
    unit: string;
    system?: string;
    code?: string;
  };
  daysSupply?: number;
  status?: "preparation" | "in-progress" | "cancelled" | "on-hold" | "completed" | "entered-in-error" | "stopped" | "declined" | "unknown";
  whenPrepared?: string;
  whenHandedOver?: string;
  dosageInstruction?: Array<{
    text?: string;
    timing?: {
      repeat?: {
        frequency?: number;
        period?: number;
        periodUnit?: "d" | "s" | "h" | "min" | "wk" | "mo" | "a";
      };
    };
    route?: {
      coding: Array<{
        system: string;
        code: string;
        display?: string;
      }>;
    };
    doseQuantity?: {
      value: number;
      unit: string;
      system?: string;
      code?: string;
    };
  }>;
  note?: string;
}): FhirMedicationDispense {
  return {
    resourceType: "MedicationDispense",
    status: input.status || "completed",
    medicationCodeableConcept: {
      coding: [
        {
          system: "http://www.nlm.nih.gov/research/umls/rxnorm",
          code: input.medicationCode,
          display: input.medicationDisplay || input.medicationCode,
        },
      ],
    },
    subject: { reference: `Patient/${input.patientId}` },
    performer: input.practitionerId
      ? [{ actor: { reference: `Practitioner/${input.practitionerId}` } }]
      : undefined,
    authorizingPrescription: input.medicationRequestId
      ? [{ reference: `MedicationRequest/${input.medicationRequestId}` }]
      : undefined,
    quantity: input.quantity
      ? {
          value: input.quantity.value,
          unit: input.quantity.unit,
          system: input.quantity.system || "http://unitsofmeasure.org",
          code: input.quantity.code || input.quantity.unit,
        }
      : undefined,
    daysSupply: input.daysSupply
      ? { value: input.daysSupply, unit: "days", system: "http://unitsofmeasure.org", code: "d" }
      : undefined,
    whenPrepared: input.whenPrepared,
    whenHandedOver: input.whenHandedOver,
    dosageInstruction: input.dosageInstruction?.map((dosage) => ({
      text: dosage.text,
      timing: dosage.timing?.repeat
        ? {
            repeat: {
              frequency: dosage.timing.repeat.frequency,
              period: dosage.timing.repeat.period,
              periodUnit: dosage.timing.repeat.periodUnit,
            },
          }
        : undefined,
      route: dosage.route,
      doseQuantity: dosage.doseQuantity
        ? {
            value: dosage.doseQuantity.value,
            unit: dosage.doseQuantity.unit,
            system: dosage.doseQuantity.system || "http://unitsofmeasure.org",
            code: dosage.doseQuantity.code || dosage.doseQuantity.unit,
          }
        : undefined,
    })),
    note: input.note ? [{ text: input.note }] : undefined,
  };
}

export function buildTaskResource(input: {
  patientId: string;
  ownerId?: string;
  focusId?: string;
  code: string;
  status?: "draft" | "requested" | "received" | "accepted" | "rejected" | "ready" | "cancelled" | "in-progress" | "on-hold" | "failed" | "completed" | "entered-in-error";
  priority?: "routine" | "urgent" | "asap" | "stat";
  intent?: "unknown" | "proposal" | "plan" | "order" | "original-order" | "reflex-order" | "filler-order" | "instance-order" | "option";
  description?: string;
  input?: Array<{
    type: string;
    valueReference?: { reference: string };
    valueString?: string;
  }>;
  output?: Array<{
    type: string;
    valueReference?: { reference: string };
    valueString?: string;
  }>;
}): FhirTask {
  return {
    resourceType: "Task",
    status: input.status || "requested",
    intent: input.intent || "order",
    code: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/task-code",
          code: input.code,
          display: input.code,
        },
      ],
    },
    for: { reference: `Patient/${input.patientId}` },
    owner: input.ownerId ? { reference: `Practitioner/${input.ownerId}` } : undefined,
    focus: input.focusId ? { reference: input.focusId } : undefined,
    priority: input.priority || "routine",
    description: input.description,
    input: input.input?.map((i) => ({
      type: {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/task-param", code: i.type }],
      },
      valueReference: i.valueReference,
      valueString: i.valueString,
    })),
    output: input.output?.map((o) => ({
      type: {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/task-param", code: o.type }],
      },
      valueReference: o.valueReference,
      valueString: o.valueString,
    })),
  };
}

export async function fetchMedicationRequests(
  patientId: string,
  ctx: MedplumContext,
): Promise<FhirMedicationRequest[]> {
  const requests = await ctx.client.searchResources("MedicationRequest", {
    patient: patientId,
    _count: 100,
    _sort: "-authoredOn",
  });
  return requests;
}

export async function fetchMedicationDispenses(
  patientId: string,
  ctx: MedplumContext,
): Promise<FhirMedicationDispense[]> {
  const dispenses = await ctx.client.searchResources("MedicationDispense", {
    patient: patientId,
    _count: 100,
    _sort: "-whenHandedOver",
  });
  return dispenses;
}