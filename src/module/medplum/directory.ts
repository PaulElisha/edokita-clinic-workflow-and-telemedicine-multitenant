/** @format */

import { medplum } from "@medplum";
import type { FhirPractitioner } from "@shared/types/fhir.ts";
import { IDENTIFIER_SYSTEM } from "@shared/util/fhir.ts";

export interface MedplumUser {
 id?: string;
 uuid?: string;
 username?: string;
 email?: string;
 fname?: string;
 lname?: string;
 specialty?: string | null;
 npi?: string | null;
}

const USER_DIRECTORY_TTL_MS = 60_000;

let directoryCache:
 | { expiresAt: number; users: MedplumUser[] }
 | undefined;

function mapPractitioner(practitioner: FhirPractitioner): MedplumUser {
 const name = practitioner.name?.[0];
 const email = practitioner.telecom?.find(
  (t) => t.system === "email" && t.value,
 )?.value;
 const npi = practitioner.identifier?.find(
  (i) => i.system === IDENTIFIER_SYSTEM.npi,
 )?.value;
 const specialty = practitioner.qualification
  ?.map((q) => q.code?.text)
  .find((text): text is string => Boolean(text));

 return {
  id: practitioner.id,
  uuid: practitioner.id,
  email,
  fname: name?.given?.join(" ") || undefined,
  lname: name?.family,
  specialty,
  npi,
 };
}

export async function listMedplumUsers(): Promise<MedplumUser[]> {
 if (directoryCache && directoryCache.expiresAt > Date.now()) {
  return directoryCache.users;
 }
 const practitioners = await medplum.searchResources("Practitioner", {
  _count: 200,
 });
 const users = practitioners.map(mapPractitioner);
 directoryCache = {
  expiresAt: Date.now() + USER_DIRECTORY_TTL_MS,
  users,
 };
 return users;
}
