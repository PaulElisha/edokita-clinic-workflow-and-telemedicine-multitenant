/** @format */
import type { CodeableConcept } from "@medplum/fhirtypes";

export const IDENTIFIER_SYSTEM = {
 npi: "http://hl7.org/fhir/sid/us-npi",
 stateLicense: "urn:oid:2.16.840.1.113883.4.3.1",
} as const;

export interface TelecomInput {
 email?: string;
 work?: string;
 home?: string;
 mobile?: string;
 fax?: string;
}

export interface TelecomPoint {
 system: "phone" | "email" | "fax";
 value: string;
 use?: string;
}

export function buildTelecom(input: TelecomInput): TelecomPoint[] {
 const points: TelecomPoint[] = [];
 if (input.work)
  points.push({ system: "phone", value: input.work, use: "work" });
 if (input.home)
  points.push({ system: "phone", value: input.home, use: "home" });
 if (input.mobile)
  points.push({ system: "phone", value: input.mobile, use: "mobile" });
 if (input.fax) points.push({ system: "fax", value: input.fax, use: "work" });
 if (input.email)
  points.push({ system: "email", value: input.email, use: "work" });
 return points;
}

export const CODE_SYSTEMS: Record<string, string> = {
 icd10: "http://hl7.org/fhir/sid/icd-10",
 icd9: "http://hl7.org/fhir/sid/icd-9-cm",
 snomed: "http://snomed.info/sct",
 loinc: "http://loinc.org",
 rxnorm: "http://www.nlm.nih.gov/research/umls/rxnorm",
 cpt: "http://www.ama-assn.org/go/cpt",
};

export function codeableConcept(
 text?: string,
 code?: string,
 codeType?: string,
): CodeableConcept | undefined {
 if (!text && !code) return undefined;
 const system = codeType
  ? (CODE_SYSTEMS[codeType.toLowerCase()] ?? codeType)
  : undefined;
 return {
  ...(text ? { text } : {}),
  ...(code
   ? {
      coding: [
       {
        ...(system ? { system } : {}),
        code,
        ...(text ? { display: text } : {}),
       },
      ],
     }
   : {}),
 };
}

export function diagnosisConcept(value?: string): CodeableConcept | undefined {
 if (!value) return undefined;
 const separator = value.indexOf(":");
 if (separator === -1) return codeableConcept(value);
 const type = value.slice(0, separator);
 const code = value.slice(separator + 1);
 return codeableConcept(value, code, type);
}

export function diagnosisText(value?: CodeableConcept): string | undefined {
 if (!value) return undefined;
 const coding = value.coding?.[0];
 if (coding?.code && coding.system) {
  const prefix =
   Object.entries(CODE_SYSTEMS).find(([, url]) => url === coding.system)?.[0] ??
   coding.system;
  return `${prefix}:${coding.code}`;
 }
 return value.text ?? coding?.code;
}
