/** @format */

import { medplum } from "@medplum";
import type { FhirCapabilityStatement } from "@shared/types/fhir.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";

interface VersionInfo {
 engine: string;
 version: string | null;
 details: Record<string, unknown> | null;
 fhirVersion: string;
 baseUrl: string;
}

interface CapabilitySummary {
 fhirVersion: string;
 resourceTypes: string[];
}

export class SystemService {
 static version = async (): Promise<Result<VersionInfo>> => {
  try {
   const metadata = await medplum.get<FhirCapabilityStatement>("/metadata");
   const software = metadata.software;
   return [
    {
     engine: software?.name ?? "medplum",
     version: software?.version ?? null,
     details: software
      ? { name: software.name, version: software.version }
      : null,
     fhirVersion: metadata.fhirVersion ?? "R4",
     baseUrl: medplum.getBaseUrl(),
    },
    null,
   ];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 static capability = async (): Promise<Result<CapabilitySummary>> => {
  try {
   const metadata = await medplum.get<FhirCapabilityStatement>("/metadata");
   return [
    {
     fhirVersion: metadata.fhirVersion ?? "R4",
     resourceTypes: (metadata.rest?.[0]?.resource ?? [])
      .map((r) => r.type ?? "")
      .filter(Boolean),
    },
    null,
   ];
  } catch (e) {
   return [null, asError(e)];
  }
 };
}

