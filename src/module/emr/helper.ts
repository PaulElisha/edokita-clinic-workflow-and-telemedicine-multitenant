/** @format */

import type { MedplumContext } from "@medplum";

import {
  conceptText,
  mapClinical,
  mapEncounter,
  referenceId,
  type MappedEncounter,
  type MappedProvider,
} from "@shared/util/fhir-mapper.ts";
import { eq } from "drizzle-orm";
import { db } from "@db/db.ts";
import { emrRecordAuthors } from "@db/schema/emr.ts";
import { users } from "@db/schema/user.ts";
import { staff } from "@db/schema/staff.ts";
import type {
  AllergyInput,
  ConditionInput,
  CreateEncounterInput,
  MedicationInput,
  ObservationInput,
  RecordVitalsInput,
  SoapNoteInput,
} from "@module/emr/emr.service.ts";
import type {
  FhirAllergyIntolerance,
  FhirClinicalResource,
  FhirCondition,
  FhirDocumentReference,
  FhirEncounter,
  FhirMedicationRequest,
  FhirObservation,
  FhirQuantity,
  FhirResourceType,
} from "@shared/types/fhir.ts";
import type {
  ClinicalItem,
  ClinicalKind,
  ClinicalSearchResult,
  ObservationItem,
  ObservationResult,
  ObservationValue,
  SoapNote,
} from "@module/emr/emr.service.ts";
import type { Result } from "@shared/types.ts";
import { toDateString } from "@shared/util/date.ts";
import asError from "@shared/error/as-error.ts";
import * as APIError from "@error/APIError.ts";
import { findUserNamesByPractitionerIds } from "@module/user/helper.ts";
import { asString } from "@shared/util/string.ts";
import { codeableConcept, diagnosisConcept } from "@shared/util/fhir.ts";

const CLINICAL_RESOURCES: Record<ClinicalKind, string> = {
  conditions: "Condition",
  allergies: "AllergyIntolerance",
  medications: "MedicationRequest",
  immunizations: "Immunization",
  procedures: "Procedure",
  encounters: "Encounter",
};

export type EmrResourceType =
  | "encounter"
  | "condition"
  | "allergy"
  | "medication"
  | "soap_note"
  | "lab_order"
  | "lab_result"
  | "observation";

const KIND_RESOURCE: Partial<Record<ClinicalKind, EmrResourceType>> = {
  conditions: "condition",
  allergies: "allergy",
  medications: "medication",
  encounters: "encounter",
};

interface EmrAttribution {
  provider: MappedProvider;
  authoredAt: string;
}

type EmrAuthorMap = Map<string, EmrAttribution>;

export async function recordEmrAuthor(
  patientId: string,
  resourceType: EmrResourceType,
  resourceId: string,
  authorUserId: string,
): Promise<void> {
  try {
    await db
      .insert(emrRecordAuthors)
      .values({ patientId, resourceType, resourceId, authorUserId })
      .onConflictDoNothing();
  } catch {
    // best-effort only
  }
}

export interface EmrAuthorEntry {
  resourceType: EmrResourceType;
  resourceId: string;
}

export async function recordEmrAuthors(
  patientId: string,
  authorUserId: string,
  entries: EmrAuthorEntry[],
): Promise<void> {
  if (entries.length === 0) return;
  try {
    await db
      .insert(emrRecordAuthors)
      .values(
        entries.map((e) => ({
          patientId,
          resourceType: e.resourceType,
          resourceId: e.resourceId,
          authorUserId,
        })),
      )
      .onConflictDoNothing();
  } catch {
    // best-effort only
  }
}

export async function findEmrAuthorsByPatient(
  patientId: string,
): Promise<EmrAuthorMap> {
  const authors: EmrAuthorMap = new Map();
  const rows = await db
    .select({
      resourceType: emrRecordAuthors.resourceType,
      resourceId: emrRecordAuthors.resourceId,
      createdAt: emrRecordAuthors.createdAt,
      practitionerId: staff.medplumPractitionerId,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(emrRecordAuthors)
    .innerJoin(users, eq(users.id, emrRecordAuthors.authorUserId))
    .leftJoin(staff, eq(staff.userId, users.id))
    .where(eq(emrRecordAuthors.patientId, patientId));

  for (const row of rows) {
    const name = [row.firstName, row.lastName]
      .filter((part): part is string => Boolean(part))
      .join(" ")
      .trim();
    authors.set(`${row.resourceType}:${row.resourceId}`, {
      provider: {
        id: row.practitionerId ?? undefined,
        name: name || undefined,
      },
      authoredAt: row.createdAt.toISOString(),
    });
  }
  return authors;
}

function applyClinicalAuthors(
  items: ClinicalItem[],
  type: EmrResourceType,
  authors: EmrAuthorMap,
): void {
  for (const item of items) {
    const author = item.id ? authors.get(`${type}:${item.id}`) : undefined;
    if (!author) continue;
    item.provider = author.provider;
    item.authoredAt = author.authoredAt;
  }
}

export async function searchClinical(
  kind: ClinicalKind,
  patientId: string,
  authors: EmrAuthorMap | undefined,
  ctx: MedplumContext,
): Promise<Result<ClinicalSearchResult>> {
  try {
    const resourceType = CLINICAL_RESOURCES[kind];
    const resources = await ctx.client.searchResources(
      resourceType as FhirResourceType,
      {
        patient: `Patient/${patientId}`,
        _count: 200,
      },
    );

    const items: ClinicalItem[] = resources.map((r) =>
      kind === "encounters"
        ? mapEncounter(r as FhirEncounter)
        : mapClinical(r as FhirClinicalResource, kind),
    );

    const providerIds = items
      .map((i) => i.provider?.id)
      .filter((id): id is string => Boolean(id));
    if (providerIds.length > 0) {
      const names = await findUserNamesByPractitionerIds(providerIds);
      for (const item of items) {
        const id = item.provider?.id;
        const name = id ? names.get(id) : undefined;
        if (item.provider && name) item.provider.name = name;
      }
    }

    const attributionType = KIND_RESOURCE[kind];
    if (attributionType) {
      const authorMap = authors ?? (await findEmrAuthorsByPatient(patientId));
      applyClinicalAuthors(items, attributionType, authorMap);
    }

    return [{ kind, total: resources.bundle.total ?? items.length, items }, null];
  } catch (e) {
    return [null, asError(e)];
  }
}

function toValue(
  quantity?: FhirQuantity,
  text?: string,
  integer?: number,
): ObservationValue | undefined {
  if (quantity && quantity.value !== undefined) {
    return { value: quantity.value, unit: quantity.unit ?? quantity.code };
  }
  if (typeof text === "string") return { value: text };
  if (typeof integer === "number") return { value: integer };
  return undefined;
}

function observationValue(o: FhirObservation): ObservationValue | undefined {
  const quantity = toValue(o.valueQuantity);
  if (quantity) return quantity;
  if (typeof o.valueString === "string") return { value: o.valueString };
  if (typeof o.valueInteger === "number") return { value: o.valueInteger };
  if (typeof o.valueBoolean === "boolean") return { value: o.valueBoolean };
  if (o.valueCodeableConcept) {
    const text = conceptText(o.valueCodeableConcept);
    if (text) return { value: text };
  }
  return undefined;
}

export function mapObservation(o: FhirObservation): ObservationItem {
  const components = (o.component ?? [])
    .map((c) => {
      const value =
        toValue(c.valueQuantity) ??
        toValue(undefined, c.valueString, c.valueInteger) ??
        (c.valueCodeableConcept
          ? { value: conceptText(c.valueCodeableConcept) }
          : undefined);
      return {
        code: conceptText(c.code),
        value,
      };
    })
    .filter((c) => Boolean(c.code) && c.value !== undefined);
  const value = observationValue(o);
  const referenceRange = (o.referenceRange ?? [])
    .map((r) => ({
      low: r.low?.value,
      high: r.high?.value,
      unit: r.low?.unit ?? r.high?.unit,
      text: r.text,
    }))
    .filter(
      (r) => r.low !== undefined || r.high !== undefined || Boolean(r.text),
    );
  const item: ObservationItem = {
    id: o.id,
    code: conceptText(o.code),
    category: (o.category ?? [])
      .map((c) => c.text ?? c.coding?.[0]?.code)
      .filter((c): c is string => Boolean(c)),
    effective: o.effectiveDateTime,
    value,
    encounterId: referenceId(o.encounter),
  };
  const ranged = referenceRange.length > 0 ? { ...item, referenceRange } : item;
  return components.length > 0 ? { ...ranged, components } : ranged;
}

function attributeObservation(
  item: ObservationItem,
  authorMap: EmrAuthorMap,
): ObservationItem {
  const author =
    (item.encounterId
      ? authorMap.get(`encounter:${item.encounterId}`)
      : undefined) ??
    (item.id ? authorMap.get(`observation:${item.id}`) : undefined) ??
    (item.id ? authorMap.get(`lab_result:${item.id}`) : undefined);
  if (!author) return item;
  return { ...item, provider: author.provider, authoredAt: author.authoredAt };
}

export async function searchObservations(
  patientId: string,
  category: string | undefined,
  authors: EmrAuthorMap | undefined,
  ctx: MedplumContext,
): Promise<Result<ObservationResult>> {
  try {
    const params: Record<string, string | number | undefined> = {
      patient: `Patient/${patientId}`,
      _count: 200,
    };
    if (category) params.category = category;
    const resources = await ctx.client.searchResources("Observation", params);
    const items = resources.map(mapObservation);

    const authorMap = authors ?? (await findEmrAuthorsByPatient(patientId));
    const attributed = items.map((item) => attributeObservation(item, authorMap));

    return [
      { total: resources.bundle.total ?? attributed.length, items: attributed },
      null,
    ];
  } catch (e) {
    return [null, asError(e)];
  }
}

export async function getObservationResource(
  patientId: string,
  observationId: string,
  authors: EmrAuthorMap | undefined,
  ctx: MedplumContext,
): Promise<Result<ObservationItem>> {
  try {
    const observation = await ctx.client.readResource("Observation", observationId);
    if (referenceId(observation.subject) !== patientId) {
      return [null, APIError.notFound("Observation not found")];
    }
    const item = mapObservation(observation);
    const authorMap = authors ?? (await findEmrAuthorsByPatient(patientId));
    return [attributeObservation(item, authorMap), null];
  } catch (e) {
    return [null, asError(e)];
  }
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function num(value: string | number | undefined): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export function buildObservationResource(
  input: Partial<ObservationInput>,
  patientId: string,
): FhirObservation {
  const numeric = num(input.value);
  const code = codeableConcept(input.description, input.code, input.codeType);
  return {
    resourceType: "Observation",
    status:
      (input.status as FhirObservation["status"] | undefined) ?? "final",
    category: input.category ? [codeableConcept(input.category)!] : undefined,
    code: code ?? { text: input.description ?? input.code ?? "Observation" },
    subject: { reference: `Patient/${patientId}` },
    encounter: input.encounterId
      ? { reference: `Encounter/${input.encounterId}` }
      : undefined,
    effectiveDateTime: input.date,
    ...(numeric !== undefined
      ? {
          valueQuantity: {
            value: numeric,
            ...(input.unit
              ? {
                  unit: input.unit,
                  code: input.unit,
                  system: "http://unitsofmeasure.org",
                }
              : {}),
          },
        }
      : input.value !== undefined
      ? { valueString: asString(input.value) }
      : {}),
    note: input.note ? [{ text: input.note }] : undefined,
  };
}

export function buildEncounterResource(
  input: CreateEncounterInput,
  patientId: string,
): FhirEncounter {
  const classCode = input.classCode ?? "AMB";
  return {
    resourceType: "Encounter",
    status: "finished",
    class: {
      system: "http://terminology.hl7.org/CodeSystem/v3-ActCode",
      code: classCode,
      display: classCode,
    },
    subject: { reference: `Patient/${patientId}` },
    participant: input.providerId
      ? [
          {
            individual: { reference: `Practitioner/${input.providerId}` },
            type: [{ coding: [{ code: "PPRF" }], text: "Primary Performer" }],
          },
        ]
      : undefined,
    period: { start: input.date ?? new Date().toISOString() },
    reasonCode: input.reason ? [codeableConcept(input.reason)!] : undefined,
    serviceProvider: input.facilityId
      ? { reference: `Organization/${input.facilityId}` }
      : undefined,
  };
}

function vitalComponents(
  input: RecordVitalsInput,
): FhirObservation["component"] {
  const components: NonNullable<FhirObservation["component"]> = [];
  const add = (
    code: string,
    display: string,
    value: number | undefined,
    unit: string,
  ) => {
    if (value === undefined) return;
    components.push({
      code: codeableConcept(display, code, "loinc") ?? { text: display },
      valueQuantity: {
        value,
        unit,
        code: unit,
        system: "http://unitsofmeasure.org",
      },
    });
  };

  add("8480-6", "Systolic blood pressure", num(input.systolic), "mm[Hg]");
  add("8462-4", "Diastolic blood pressure", num(input.diastolic), "mm[Hg]");
  add("8867-4", "Heart rate", num(input.pulse), "/min");
  add("9279-1", "Respiratory rate", num(input.respiration), "/min");
  add("2708-6", "Oxygen saturation", num(input.oxygenSaturation), "%");
  add("29463-7", "Body weight", num(input.weightKg), "kg");
  add("8302-2", "Body height", num(input.heightCm), "cm");
  const weight = num(input.weightKg);
  const height = num(input.heightCm);
  if (weight !== undefined && height !== undefined && height > 0) {
    add(
      "39156-5",
      "Body mass index",
      round(weight / (height / 100) ** 2, 2),
      "kg/m2",
    );
  }
  add("8310-5", "Body temperature", num(input.temperatureC), "Cel");
  add("8280-0", "Waist circumference", num(input.waistCircumference), "cm");
  add("9843-4", "Head circumference", num(input.headCircumference), "cm");
  return components;
}

export function buildVitalsResource(
  input: RecordVitalsInput,
  patientId: string,
  encounterId: string,
): FhirObservation {
  return {
    resourceType: "Observation",
    status: "final",
    category: [
      {
        coding: [
          {
            system: "http://terminology.hl7.org/CodeSystem/observation-category",
            code: "vital-signs",
            display: "Vital Signs",
          },
        ],
        text: "vital-signs",
      },
    ],
    code: codeableConcept("Vital signs", "8716-3", "loinc") ?? {
      text: "Vital signs",
    },
    subject: { reference: `Patient/${patientId}` },
    encounter: { reference: `Encounter/${encounterId}` },
    effectiveDateTime: input.date ?? new Date().toISOString(),
    component: vitalComponents(input),
    note: input.note ? [{ text: input.note }] : undefined,
  };
}

export function buildConditionResource(
  input: ConditionInput,
  patientId: string,
): FhirCondition {
  return {
    resourceType: "Condition",
    clinicalStatus: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/condition-clinical",
          code: input.endDate ? "resolved" : "active",
        },
      ],
    },
    verificationStatus: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/condition-ver-status",
          code: "confirmed",
        },
      ],
    },
    code: diagnosisConcept(input.diagnosis) ?? { text: input.title },
    subject: { reference: `Patient/${patientId}` },
    onsetDateTime: input.beginDate,
    abatementDateTime: input.endDate,
  };
}

export function buildAllergyResource(
  input: AllergyInput,
  patientId: string,
): FhirAllergyIntolerance {
  return {
    resourceType: "AllergyIntolerance",
    clinicalStatus: {
      coding: [
        {
          system:
            "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical",
          code: input.endDate ? "resolved" : "active",
        },
      ],
    },
    verificationStatus: {
      coding: [
        {
          system:
            "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification",
          code: "confirmed",
        },
      ],
    },
    code: diagnosisConcept(input.diagnosis) ?? { text: input.title },
    patient: { reference: `Patient/${patientId}` },
    onsetDateTime: input.beginDate,
    recordedDate: input.beginDate,
    note: input.comments ? [{ text: input.comments }] : undefined,
  };
}

export function buildMedicationResource(
  input: MedicationInput,
  patientId: string,
): FhirMedicationRequest {
  return {
    resourceType: "MedicationRequest",
    status: input.endDate ? "completed" : "active",
    intent: "order",
    medicationCodeableConcept: codeableConcept(input.title) ?? {
      text: input.title,
    },
    subject: { reference: `Patient/${patientId}` },
    authoredOn: input.beginDate ?? toDateString(new Date()),
    reasonCode: input.diagnosis
      ? [diagnosisConcept(input.diagnosis)!]
      : undefined,
  };
}

export function buildSoapNoteResource(
  input: SoapNoteInput,
  patientId: string,
  encounterId: string,
): FhirDocumentReference {
  return {
    resourceType: "DocumentReference",
    status: "current",
    type: codeableConcept("SOAP Note", "soap-note"),
    category: [codeableConcept("Clinical Note", "clinical-note")!],
    subject: { reference: `Patient/${patientId}` },
    context: { encounter: [{ reference: `Encounter/${encounterId}` }] },
    date: new Date().toISOString(),
    description: `SOAP note ${new Date().toISOString()}`,
    content: [
      {
        attachment: {
          contentType: "application/json",
          data: Buffer.from(JSON.stringify(input)).toString("base64"),
        },
      },
    ],
  };
}

export function mapSoapNote(resource: FhirDocumentReference): SoapNote {
  const data = resource.content?.[0]?.attachment?.data;
  let note: Record<string, unknown> = {};
  if (data) {
    try {
      note = JSON.parse(Buffer.from(data, "base64").toString("utf8"));
    } catch {
      note = {};
    }
  }
  return {
    ...note,
    id: resource.id,
    patientId: referenceId(resource.subject),
    encounterId: referenceId(resource.context?.encounter?.[0]),
  };
}

export function latestEncounter(
  items: ClinicalItem[],
): MappedEncounter | undefined {
  let latest: MappedEncounter | undefined;
  for (const item of items) {
    if (!("start" in item) || !item.start) continue;
    if (!latest?.start || item.start > latest.start) {
      latest = item;
      continue;
    }
    if (
      item.start === latest.start &&
      (item.authoredAt ?? "") > (latest.authoredAt ?? "")
    ) {
      latest = item;
    }
  }
  return latest;
}