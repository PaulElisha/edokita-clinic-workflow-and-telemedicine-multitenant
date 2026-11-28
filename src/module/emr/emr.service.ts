/** @format */

import type { MedplumContext } from "@medplum";

import { z } from "zod";
import { Transactional } from "@db/transaction.ts";
import {
 type MappedClinical,
 type MappedEncounter,
 type MappedProvider,
 mapClinical,
 mapEncounter,
 referenceId,
} from "@shared/util/fhir-mapper.ts";
import {
 buildAllergyResource,
 buildConditionResource,
 buildEncounterResource,
 buildMedicationResource,
 buildObservationResource,
 buildSoapNoteResource,
 buildVitalsResource,
 findEmrAuthorsByPatient,
 mapObservation,
 mapSoapNote,
 recordEmrAuthor,
 getObservationResource,
 latestEncounter,
 searchClinical,
 searchObservations,
 type EmrResourceType,
} from "@module/emr/helper.ts";
import type {
 FhirDocumentReference,
 FhirEncounter,
 FhirObservation,
} from "@shared/types/fhir.ts";
import type { ListResult, Result } from "@shared/types.ts";
import * as APIError from "@error/APIError.ts";
import asError from "@shared/error/as-error.ts";

const clinicalKindSchema = z.enum([
 "conditions",
 "allergies",
 "medications",
 "immunizations",
 "procedures",
 "encounters",
]);
export type ClinicalKind = z.infer<typeof clinicalKindSchema>;

export const emrPatientParamSchema = z.object({
 patientId: z.string().min(1),
});
export type EmrPatientParam = z.infer<typeof emrPatientParamSchema>;

export const emrClinicalParamSchema = emrPatientParamSchema.extend({
 kind: clinicalKindSchema,
});
export type EmrClinicalParam = z.infer<typeof emrClinicalParamSchema>;

export const emrEncounterParamSchema = emrPatientParamSchema.extend({
 encounterId: z.string().min(1),
});
export type EmrEncounterParam = z.infer<typeof emrEncounterParamSchema>;

export const encounterBodySchema = z
 .object({
  date: z.string().optional(),
  reason: z.string().optional(),
  categoryId: z.string().optional(),
  facilityId: z.string().optional(),
  billingFacility: z.string().optional(),
  providerId: z.string().optional(),
  classCode: z.string().optional(),
  sensitivity: z.string().optional(),
 })
 .refine((v) => Object.values(v).some((x) => x !== undefined), {
  message: "At least one field must be provided",
 });
export type CreateEncounterInput = z.infer<typeof encounterBodySchema>;

const vitalMeasurementKeys = [
 "systolic",
 "diastolic",
 "weightKg",
 "heightCm",
 "temperatureC",
 "pulse",
 "respiration",
 "oxygenSaturation",
 "waistCircumference",
 "headCircumference",
] as const;

export const vitalsBodySchema = z
 .object({
  date: z.string().optional(),
  systolic: z.coerce.number().optional(),
  diastolic: z.coerce.number().optional(),
  weightKg: z.coerce.number().positive().optional(),
  heightCm: z.coerce.number().positive().optional(),
  temperatureC: z.coerce.number().optional(),
  temperatureMethod: z.string().optional(),
  pulse: z.coerce.number().optional(),
  respiration: z.coerce.number().optional(),
  oxygenSaturation: z.coerce.number().optional(),
  waistCircumference: z.coerce.number().positive().optional(),
  headCircumference: z.coerce.number().positive().optional(),
  note: z.string().optional(),
 })
 .refine((v) => vitalMeasurementKeys.some((key) => v[key] !== undefined), {
  message: "At least one vital measurement is required",
 });
export type RecordVitalsInput = z.infer<typeof vitalsBodySchema>;

const diagnosisSchema = z
 .string()
 .regex(/^[A-Za-z0-9_-]+:.+$/, "Expected `<codetype>:<code>`");
const isoDateSchema = z
 .string()
 .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

export const conditionBodySchema = z.object({
 title: z.string().min(1),
 beginDate: isoDateSchema,
 endDate: isoDateSchema.optional(),
 diagnosis: diagnosisSchema.optional(),
});
export type ConditionInput = z.infer<typeof conditionBodySchema>;

export const allergyBodySchema = conditionBodySchema.extend({
 comments: z.string().optional(),
});
export type AllergyInput = z.infer<typeof allergyBodySchema>;

export const medicationBodySchema = z.object({
 title: z.string().min(1),
 beginDate: isoDateSchema.optional(),
 endDate: isoDateSchema.optional(),
 diagnosis: diagnosisSchema.optional(),
});
export type MedicationInput = z.infer<typeof medicationBodySchema>;

export const soapNoteBodySchema = z.object({
 subjective: z.string().min(2).max(65535),
 objective: z.string().min(2).max(65535),
 assessment: z.string().min(2).max(65535),
 plan: z.string().min(2).max(65535),
});
export type SoapNoteInput = z.infer<typeof soapNoteBodySchema>;

export const observationBodySchema = z.object({
 encounterId: z.string().min(1),
 category: z.string().optional(),
 code: z.string().min(1),
 codeType: z.string().optional(),
 description: z.string().min(1),
 value: z.string().optional(),
 unit: z.string().optional(),
 status: z.string().optional(),
 type: z.string().optional(),
 date: z.string().optional(),
 endDate: z.string().optional(),
 note: z.string().optional(),
});
export type ObservationInput = z.infer<typeof observationBodySchema>;

export const observationUpdateSchema = observationBodySchema.partial();

export const emrClinicalItemParamSchema = emrPatientParamSchema.extend({
 itemId: z.string().min(1),
});
export type EmrClinicalItemParam = z.infer<typeof emrClinicalItemParamSchema>;

export const emrSoapNoteParamSchema = emrEncounterParamSchema.extend({
 noteId: z.string().min(1),
});
export type EmrSoapNoteParam = z.infer<typeof emrSoapNoteParamSchema>;

export const emrVitalItemParamSchema = emrEncounterParamSchema.extend({
 vitalId: z.string().min(1),
});
export type EmrVitalItemParam = z.infer<typeof emrVitalItemParamSchema>;

export const emrObservationParamSchema = emrPatientParamSchema.extend({
 observationId: z.string().min(1),
});
export type EmrObservationParam = z.infer<typeof emrObservationParamSchema>;

export type SoapNote = Partial<SoapNoteInput> & {
 id?: string;
 patientId?: string;
 encounterId?: string;
 provider?: MappedProvider;
 authoredAt?: string;
};

export type ClinicalItem = MappedClinical | MappedEncounter;

export type ClinicalSearchResult = ListResult<ClinicalItem> & {
 kind: ClinicalKind;
};

export interface ObservationValue {
 value?: number | string | boolean;
 unit?: string;
}

interface ObservationReferenceRange {
 low?: number;
 high?: number;
 unit?: string;
 text?: string;
}

export interface ObservationItem {
 id?: string;
 code?: string;
 category: string[];
 effective?: string;
 value?: ObservationValue;
 referenceRange?: ObservationReferenceRange[];
 components?: Array<{ code?: string; value?: ObservationValue }>;
 encounterId?: string;
 provider?: MappedProvider;
 authoredAt?: string;
}

export type ObservationResult = ListResult<ObservationItem>;

interface LastAttended {
 encounterId?: string;
 date?: string;
 provider?: MappedProvider;
 authoredAt?: string;
}

interface ClinicalSummary {
 patientId: string;
 conditions: ClinicalSearchResult;
 allergies: ClinicalSearchResult;
 medications: ClinicalSearchResult;
 immunizations: ClinicalSearchResult;
 procedures: ClinicalSearchResult;
 encounters: ClinicalSearchResult;
 vitals: ObservationResult;
 labs: ObservationResult;
 lastAttended?: LastAttended;
}

export class EmrService {
 @Transactional()
 static async recordAuthor(
  patientId: string,
  type: EmrResourceType,
  resourceId: string,
  authorUserId: string,
 ): Promise<void> {
  await recordEmrAuthor(patientId, type, resourceId, authorUserId);
 }

 static summary = async (
  patientId: string,
  ctx: MedplumContext,
 ): Promise<Result<ClinicalSummary>> => {
  const authors = await findEmrAuthorsByPatient(patientId);
  const [
   conditions,
   allergies,
   medications,
   immunizations,
   procedures,
   encounters,
   vitals,
   labs,
  ] = await Promise.all([
   searchClinical("conditions", patientId, authors, ctx),
   searchClinical("allergies", patientId, authors, ctx),
   searchClinical("medications", patientId, authors, ctx),
   searchClinical("immunizations", patientId, authors, ctx),
   searchClinical("procedures", patientId, authors, ctx),
   searchClinical("encounters", patientId, authors, ctx),
   searchObservations(patientId, "vital-signs", authors, ctx),
   searchObservations(patientId, "laboratory", authors, ctx),
  ]);

  const err =
   conditions[1] ??
   allergies[1] ??
   medications[1] ??
   immunizations[1] ??
   procedures[1] ??
   encounters[1] ??
   vitals[1] ??
   labs[1];
  if (err) return [null, err];

  const last = latestEncounter((encounters[0] as ClinicalSearchResult).items);

  return [
   {
    patientId,
    conditions: conditions[0] as ClinicalSearchResult,
    allergies: allergies[0] as ClinicalSearchResult,
    medications: medications[0] as ClinicalSearchResult,
    immunizations: immunizations[0] as ClinicalSearchResult,
    procedures: procedures[0] as ClinicalSearchResult,
    encounters: encounters[0] as ClinicalSearchResult,
    vitals: vitals[0] as ObservationResult,
    labs: labs[0] as ObservationResult,
    lastAttended: last
     ? {
        encounterId: last.id,
        date: last.start,
        provider: last.provider,
        authoredAt: last.authoredAt,
       }
     : undefined,
   },
   null,
  ];
 };

 static clinical = (
  patientId: string,
  kind: ClinicalKind,
  ctx: MedplumContext,
 ): Promise<Result<ClinicalSearchResult>> => {
  return searchClinical(kind, patientId, undefined, ctx);
 };

 static observations = (
  patientId: string,
  category: string | undefined,
  ctx: MedplumContext,
 ): Promise<Result<ObservationResult>> => {
  return searchObservations(patientId, category, undefined, ctx);
 };

 static observation = (
  patientId: string,
  observationId: string,
  ctx: MedplumContext,
 ): Promise<Result<ObservationItem>> => {
  return getObservationResource(patientId, observationId, undefined, ctx);
 };

 static vitalObservations = (
  patientId: string,
  ctx: MedplumContext,
 ): Promise<Result<ObservationResult>> => {
  return searchObservations(patientId, "vital-signs", undefined, ctx);
 };

 static labObservations = (
  patientId: string,
  ctx: MedplumContext,
 ): Promise<Result<ObservationResult>> => {
  return searchObservations(patientId, "laboratory", undefined, ctx);
 };

 static createObservation = async (
  patientId: string,
  input: ObservationInput,
  ctx: MedplumContext,
 ): Promise<Result<ObservationItem>> => {
   try {
   const created = await ctx.client.createResource<FhirObservation>(
    ctx.withTenant(buildObservationResource(input, patientId)),
   );
   return [mapObservation(created), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static updateObservation = async (
  patientId: string,
  observationId: string,
  input: Partial<ObservationInput>,
  ctx: MedplumContext,
 ): Promise<Result<ObservationItem>> => {
   try {
   const existing = await ctx.client.readResource("Observation", observationId);
   if (referenceId(existing.subject) !== patientId) {
    return [null, APIError.notFound("Observation not found")];
   }
   const patch = buildObservationResource(input, patientId);
   const merged: FhirObservation = {
    ...existing,
    id: observationId,
    status: input.status
     ? (input.status as FhirObservation["status"])
     : existing.status,
    code:
     input.description !== undefined || input.code !== undefined
      ? patch.code
      : existing.code,
    category: input.category !== undefined ? patch.category : existing.category,
    encounter:
     input.encounterId !== undefined ? patch.encounter : existing.encounter,
    effectiveDateTime: input.date ?? existing.effectiveDateTime,
    note: input.note !== undefined ? patch.note : existing.note,
   };
   if (input.value !== undefined) {
    if (patch.valueQuantity) {
     merged.valueQuantity = patch.valueQuantity;
     delete merged.valueString;
    } else {
     merged.valueString = patch.valueString;
     delete merged.valueQuantity;
    }
   }
   const updated = await ctx.client.updateResource(merged);
   return [mapObservation(updated), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static deleteObservation = async (
  patientId: string,
  observationId: string,
  ctx: MedplumContext,
 ): Promise<Result<ObservationItem>> => {
   try {
   const existing = await ctx.client.readResource("Observation", observationId);
   if (referenceId(existing.subject) !== patientId) {
    return [null, APIError.notFound("Observation not found")];
   }
   await ctx.client.deleteResource("Observation", observationId);
   return [mapObservation(existing), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static encounter = async (
  patientId: string,
  encounterId: string,
  ctx: MedplumContext,
 ): Promise<Result<FhirEncounter>> => {
   try {
   const encounter = await ctx.client.readResource("Encounter", encounterId);
   if (referenceId(encounter.subject) !== patientId) {
    return [null, APIError.notFound("Encounter not found")];
   }
   return [encounter, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createEncounter = async (
  patientId: string,
  input: CreateEncounterInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedEncounter>> => {
   try {
   const created = await ctx.client.createResource<FhirEncounter>(
    ctx.withTenant(buildEncounterResource(input, patientId)),
   );
   return [mapEncounter(created), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static recordVitals = async (
  patientId: string,
  encounterId: string,
  input: RecordVitalsInput,
  ctx: MedplumContext,
 ): Promise<Result<ObservationItem>> => {
   try {
   const encounter = await ctx.client.readResource("Encounter", encounterId);
   if (referenceId(encounter.subject) !== patientId) {
    return [null, APIError.notFound("Encounter not found")];
   }
   const created = await ctx.client.createResource<FhirObservation>(
    ctx.withTenant(buildVitalsResource(input, patientId, encounterId)),
   );
   return [mapObservation(created), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static updateVitals = async (
  patientId: string,
  encounterId: string,
  vitalId: string,
  input: RecordVitalsInput,
  ctx: MedplumContext,
 ): Promise<Result<ObservationItem>> => {
   try {
   const existing = await ctx.client.readResource("Observation", vitalId);
   if (
    referenceId(existing.subject) !== patientId ||
    referenceId(existing.encounter) !== encounterId
   ) {
    return [null, APIError.notFound("Vital signs observation not found")];
   }
   const fresh = buildVitalsResource(input, patientId, encounterId);
   const components = new Map<
    string,
    NonNullable<FhirObservation["component"]>[number]
   >();
   for (const component of existing.component ?? []) {
    components.set(component.code?.coding?.[0]?.code ?? "", component);
   }
   for (const component of fresh.component ?? []) {
    components.set(component.code?.coding?.[0]?.code ?? "", component);
   }
   const updated = await ctx.client.updateResource<FhirObservation>({
    ...existing,
    id: vitalId,
    subject: { reference: `Patient/${patientId}` },
    encounter: { reference: `Encounter/${encounterId}` },
    effectiveDateTime: fresh.effectiveDateTime ?? existing.effectiveDateTime,
    component: [...components.values()],
    note: input.note !== undefined ? fresh.note : existing.note,
   });
   return [mapObservation(updated), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createCondition = async (
  patientId: string,
  input: ConditionInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedClinical>> => {
   try {
   const created = await ctx.client.createResource(
    ctx.withTenant(buildConditionResource(input, patientId)),
   );
   return [mapClinical(created, "conditions"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static updateCondition = async (
  patientId: string,
  itemId: string,
  input: ConditionInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedClinical>> => {
   try {
   const existing = await ctx.client.readResource("Condition", itemId);
   if (referenceId(existing.subject) !== patientId) {
    return [null, APIError.notFound("Condition not found")];
   }
   const updated = await ctx.client.updateResource({
    ...existing,
    ...buildConditionResource(input, patientId),
    id: itemId,
   });
   return [mapClinical(updated, "conditions"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static deleteCondition = async (
  patientId: string,
  itemId: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedClinical>> => {
   try {
   const existing = await ctx.client.readResource("Condition", itemId);
   if (referenceId(existing.subject) !== patientId) {
    return [null, APIError.notFound("Condition not found")];
   }
   await ctx.client.deleteResource("Condition", itemId);
   return [mapClinical(existing, "conditions"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createAllergy = async (
  patientId: string,
  input: AllergyInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedClinical>> => {
   try {
   const created = await ctx.client.createResource(
    ctx.withTenant(buildAllergyResource(input, patientId)),
   );
   return [mapClinical(created, "allergies"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static updateAllergy = async (
  patientId: string,
  itemId: string,
  input: AllergyInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedClinical>> => {
   try {
   const existing = await ctx.client.readResource("AllergyIntolerance", itemId);
   if (referenceId(existing.patient) !== patientId) {
    return [null, APIError.notFound("Allergy not found")];
   }
   const updated = await ctx.client.updateResource({
    ...existing,
    ...buildAllergyResource(input, patientId),
    id: itemId,
   });
   return [mapClinical(updated, "allergies"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static deleteAllergy = async (
  patientId: string,
  itemId: string,
  ctx: MedplumContext,
): Promise<Result<MappedClinical>> => {
   try {
   const existing = await ctx.client.readResource("AllergyIntolerance", itemId);
   if (referenceId(existing.patient) !== patientId) {
    return [null, APIError.notFound("Allergy not found")];
   }
   await ctx.client.deleteResource("AllergyIntolerance", itemId);
   return [mapClinical(existing, "allergies"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createMedication = async (
  patientId: string,
  input: MedicationInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedClinical>> => {
   try {
   const created = await ctx.client.createResource(
    ctx.withTenant(buildMedicationResource(input, patientId)),
   );
   return [mapClinical(created, "medications"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static updateMedication = async (
  patientId: string,
  itemId: string,
  input: MedicationInput,
  ctx: MedplumContext,
 ): Promise<Result<MappedClinical>> => {
   try {
   const existing = await ctx.client.readResource("MedicationRequest", itemId);
   if (referenceId(existing.subject) !== patientId) {
    return [null, APIError.notFound("Medication not found")];
   }
   const updated = await ctx.client.updateResource({
    ...existing,
    ...buildMedicationResource(input, patientId),
    id: itemId,
   });
   return [mapClinical(updated, "medications"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static deleteMedication = async (
  patientId: string,
  itemId: string,
  ctx: MedplumContext,
 ): Promise<Result<MappedClinical>> => {
   try {
   const existing = await ctx.client.readResource("MedicationRequest", itemId);
   if (referenceId(existing.subject) !== patientId) {
    return [null, APIError.notFound("Medication not found")];
   }
   await ctx.client.deleteResource("MedicationRequest", itemId);
   return [mapClinical(existing, "medications"), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static createSoapNote = async (
  patientId: string,
  encounterId: string,
  input: SoapNoteInput,
  ctx: MedplumContext,
 ): Promise<Result<SoapNote>> => {
   try {
   const created = await ctx.client.createResource<FhirDocumentReference>(
    ctx.withTenant(buildSoapNoteResource(input, patientId, encounterId)),
   );
   return [mapSoapNote(created), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static updateSoapNote = async (
  patientId: string,
  encounterId: string,
  noteId: string,
  input: SoapNoteInput,
  ctx: MedplumContext,
 ): Promise<Result<SoapNote>> => {
   try {
   const existing = await ctx.client.readResource("DocumentReference", noteId);
   if (
    referenceId(existing.subject) !== patientId ||
    referenceId(existing.context?.encounter?.[0]) !== encounterId
   ) {
    return [null, APIError.notFound("SOAP note not found")];
   }
   const updated = await ctx.client.updateResource<FhirDocumentReference>({
    ...existing,
    ...buildSoapNoteResource(input, patientId, encounterId),
    id: noteId,
   });
   return [mapSoapNote(updated), null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static soapNotes = async (
  patientId: string,
  encounterId: string,
  ctx: MedplumContext,
 ): Promise<Result<SoapNote[]>> => {
   try {
   const notes = await ctx.client.searchResources("DocumentReference", {
    subject: `Patient/${patientId}`,
    _count: 200,
   });
   const authors = await findEmrAuthorsByPatient(patientId);
   const items = notes
    .filter(
     (note) => referenceId(note.context?.encounter?.[0]) === encounterId,
    )
    .map((note) => {
     const mapped = mapSoapNote(note);
     const author = mapped.id
      ? authors.get(`soap_note:${mapped.id}`)
      : undefined;
     return author
      ? { ...mapped, provider: author.provider, authoredAt: author.authoredAt }
      : mapped;
    });
   return [items, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static soapNote = async (
  patientId: string,
  encounterId: string,
  noteId: string,
  ctx: MedplumContext,
 ): Promise<Result<SoapNote>> => {
   try {
   const note = await ctx.client.readResource("DocumentReference", noteId);
   if (
    referenceId(note.subject) !== patientId ||
    referenceId(note.context?.encounter?.[0]) !== encounterId
   ) {
    return [null, APIError.notFound("SOAP note not found")];
   }
   const mapped = mapSoapNote(note);
   const authors = await findEmrAuthorsByPatient(patientId);
   const author = authors.get(`soap_note:${noteId}`);
   return [
    author
     ? { ...mapped, provider: author.provider, authoredAt: author.authoredAt }
     : mapped,
    null,
   ];
  } catch (e) {
   return [null, asError(e)];
  }
 };
}

