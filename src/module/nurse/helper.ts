/** @format */

import type { FhirObservation } from "@shared/types/fhir.ts";
import type { MedplumContext } from "@medplum";

export function buildVitalsResource(input: {
  patientId: string;
  encounterId?: string;
  category?: string;
  code: string;
  valueQuantity: {
    value: number;
    unit: string;
    system?: string;
    code?: string;
  };
  effectiveDateTime?: string;
  status?: "registered" | "preliminary" | "final" | "amended";
}): FhirObservation {
  const codeMap: Record<string, { system: string; code: string; display: string }> = {
    "blood-pressure": {
      system: "http://loinc.org",
      code: "85354-9",
      display: "Blood pressure panel with all children optional",
    },
    "heart-rate": {
      system: "http://loinc.org",
      code: "8867-4",
      display: "Heart rate",
    },
    "temperature": {
      system: "http://loinc.org",
      code: "8310-5",
      display: "Body temperature",
    },
    "respiratory-rate": {
      system: "http://loinc.org",
      code: "9279-1",
      display: "Respiratory rate",
    },
    "oxygen-saturation": {
      system: "http://loinc.org",
      code: "2708-6",
      display: "Oxygen saturation",
    },
    "weight": {
      system: "http://loinc.org",
      code: "29463-7",
      display: "Body weight",
    },
    "height": {
      system: "http://loinc.org",
      code: "8302-2",
      display: "Body height",
    },
    "bmi": {
      system: "http://loinc.org",
      code: "39156-5",
      display: "Body mass index",
    },
  };

  const codeInfo = codeMap[input.code] || {
    system: "http://loinc.org",
    code: input.code,
    display: input.code,
  };

  return {
    resourceType: "Observation",
    status: input.status || "final",
    category: input.category
      ? [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/observation-category",
                code: input.category,
                display: input.category,
              },
            ],
          },
        ]
      : [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/observation-category",
                code: "vital-signs",
                display: "Vital Signs",
              },
            ],
          },
        ],
    code: {
      coding: [
        {
          system: codeInfo.system,
          code: codeInfo.code,
          display: codeInfo.display,
        },
      ],
    },
    subject: { reference: `Patient/${input.patientId}` },
    encounter: input.encounterId ? { reference: `Encounter/${input.encounterId}` } : undefined,
    effectiveDateTime: input.effectiveDateTime || new Date().toISOString(),
    valueQuantity: {
      value: input.valueQuantity.value,
      unit: input.valueQuantity.unit,
      system: input.valueQuantity.system || "http://unitsofmeasure.org",
      code: input.valueQuantity.code || input.valueQuantity.unit,
    },
  };
}

export async function fetchPatientVitals(
  patientId: string,
  ctx: MedplumContext,
): Promise<FhirObservation[]> {
  const vitals = await ctx.client.searchResources("Observation", {
    patient: patientId,
    category: "vital-signs",
    _count: 100,
    _sort: "-date",
  });
  return vitals;
}