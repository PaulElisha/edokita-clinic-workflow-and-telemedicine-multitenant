/** @format */

import type { CreatePrescriptionInput } from "@module/prescription/prescription.service.ts";
import type { FhirMedicationRequest } from "@shared/types/fhir.ts";
import { diagnosisConcept } from "@shared/util/fhir.ts";

const RXNORM_SYSTEM = "http://www.nlm.nih.gov/research/umls/rxnorm";

export function buildPrescriptionResource(
 input: CreatePrescriptionInput,
 patientId: string,
 providerId: string,
): FhirMedicationRequest {
 const dosageText = input.drugDosageInstructions ?? input.dosage?.toString();

 return {
  resourceType: "MedicationRequest",
  status: "active",
  intent: input.requestIntent === "proposal" ? "proposal" : "order",
  medicationCodeableConcept: {
   text: input.drug,
   ...(input.rxnormDrugcode
    ? {
       coding: [
        {
         system: RXNORM_SYSTEM,
         code: input.rxnormDrugcode,
         display: input.drug,
        },
       ],
      }
    : {}),
  },
  subject: { reference: `Patient/${patientId}` },
  requester: { reference: `Practitioner/${providerId}` },
  encounter: input.encounter
   ? { reference: `Encounter/${input.encounter}` }
   : undefined,
  authoredOn: input.startDate ?? new Date().toISOString(),
  reasonCode: input.diagnosis
   ? [diagnosisConcept(input.diagnosis) ?? { text: input.diagnosis }]
   : undefined,
  dosageInstruction: [
   {
    text: dosageText,
    patientInstruction: input.note,
    route: input.route ? { text: input.route } : undefined,
    timing: input.interval ? { code: { text: input.interval } } : undefined,
    doseAndRate:
     input.dosage !== undefined
      ? [{ doseQuantity: { value: input.dosage, unit: input.unit } }]
      : undefined,
   },
  ],
  dispenseRequest: {
   quantity:
    input.quantity !== undefined
     ? { value: Number(input.quantity), unit: input.unit }
     : undefined,
   numberOfRepeatsAllowed: input.refills,
  },
  substitution:
   input.substitute !== undefined
    ? { allowedBoolean: input.substitute === "true" }
    : undefined,
  note: input.note ? [{ text: input.note }] : undefined,
 };
}
