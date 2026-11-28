/** @format */

import type { CreatePatientInput } from "@module/patient/patient.service.ts";
import type { ContactPoint, HumanNameOptions } from "./types.ts";
import type { FhirPatient } from "@shared/types/fhir.ts";
import {
 calcAge,
 mapAddress,
 type MappedAddress,
 type NameParts,
 normalizeName,
} from "@shared/util/fhir-mapper.ts";
import type { Address, HumanName } from "@medplum/fhirtypes";

export const GENDER_MAP: Record<string, string> = {
 male: "male",
 m: "male",
 M: "male",
 "1": "male",
 female: "female",
 f: "female",
 F: "female",
 "2": "female",
 other: "other",
 unknown: "unknown",
};

export interface MappedPatient extends NameParts {
 id?: string;
 resourceType: string;
 gender?: string;
 birthDate?: string;
 ageYears?: number;
 active: boolean;
 phone?: string;
 email?: string;
 address?: MappedAddress;
}

export function buildHumanName(
 fname: string,
 mname: string,
 lname: string,
 options: HumanNameOptions = {},
): Array<{
 use: string;
 family: string;
 given: string[];
 prefix?: string[];
 suffix?: string[];
}> {
 return [
  {
   use: "official",
   family: lname,
   given: [fname, mname].filter((n): n is string => Boolean(n)),
   ...(options.prefix ? { prefix: [options.prefix] } : {}),
   ...(options.suffix ? { suffix: [options.suffix] } : {}),
  },
 ];
}

export function buildContactPoints(
 email: string,
 phone: string,
 use: string,
): ContactPoint[] {
 const points: ContactPoint[] = [];
 points[0] = { system: "phone", value: phone, use };
 points[1] = { system: "email", value: email, use };
 return points;
}

export function buildPatientResource(
 input: CreatePatientInput,
): Record<string, unknown> {
 const { fname, lname, mname, email, phone, birthDate } = input;
 const resource: Record<string, unknown> = {};

 resource.resourceType = "Patient";
 resource.active = true;
 resource.name = buildHumanName(fname, mname, lname);
 resource.gender = GENDER_MAP[input.gender.toLowerCase()];
 resource.telecom = buildContactPoints(email, phone, "home");
 ((resource.birthDate = birthDate),
  (resource.address = [
   {
    use: "home",
    line: input.street ? [input.street] : undefined,
    city: input.city,
    state: input.state,
    postalCode: input.postalCode,
    country: input.countryCode,
   },
  ]));

 return resource;
}

export function mapPatient(patient: FhirPatient): MappedPatient {
 const name = normalizeName(patient.name);
 const homePhone = patient.telecom?.find((t) => t.system === "phone");
 const email = patient.telecom?.find((t) => t.system === "email");
 return {
  id: patient.id,
  resourceType: patient.resourceType,
  ...name,
  gender: patient.gender,
  birthDate: patient.birthDate,
  ageYears: patient.birthDate ? calcAge(patient.birthDate) : undefined,
  active: patient.active ?? true,
  phone: homePhone?.value,
  email: email?.value,
  address: mapAddress(patient.address?.[0]),
 };
}
