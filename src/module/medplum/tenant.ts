/** @format */

import { eq } from "drizzle-orm";
import { db } from "@db/db.ts";
import { clinics } from "@db/schema/clinic.ts";
import { medplum } from "@medplum";
import * as APIError from "@error/APIError.ts";
import type { FhirOrganization } from "@shared/types/fhir.ts";

const CLINIC_ID_SYSTEM = "urn:e-dokita:clinic";
const CACHE_TTL_MS = 5 * 60 * 1000;
const FHIR_ID = /^[A-Za-z0-9.-]{1,64}$/;

interface CachedOrganization {
  organizationId?: string;
  expiresAt: number;
}

const cache = new Map<string, CachedOrganization>();

export async function resolveClinicOrganizationId(
  clinicId?: string,
): Promise<string | undefined> {
  if (!clinicId) return undefined;

  const now = Date.now();
  const cached = cache.get(clinicId);
  if (cached && cached.expiresAt > now) return cached.organizationId;

  let organizationId: string | undefined;

  // 1. Look up by externalId in our DB
  const rows = await db
    .select({ medplumOrganizationId: clinics.medplumOrganizationId })
    .from(clinics)
    .where(eq(clinics.externalId, clinicId))
    .limit(1);
  organizationId = rows[0]?.medplumOrganizationId ?? undefined;

  // 2. Search Medplum by identifier
  if (!organizationId) {
    try {
      const organizations = await medplum.searchResources("Organization", {
        identifier: `${CLINIC_ID_SYSTEM}|${clinicId}`,
        _count: 1,
      });
      organizationId = organizations[0]?.id;
    } catch {
      // fall through to direct ID lookup
    }
  }

  // 3. Try direct FHIR ID lookup
  if (!organizationId && FHIR_ID.test(clinicId)) {
    try {
      const organization = await medplum.readResource("Organization", clinicId);
      organizationId = organization.id;
    } catch {
      // no matching Organization
    }
  }

  if (organizationId) {
    cache.set(clinicId, { organizationId, expiresAt: now + CACHE_TTL_MS });
  }
  return organizationId;
}

export function invalidateClinicCache(clinicId?: string): void {
  if (clinicId) {
    cache.delete(clinicId);
    return;
  }
  cache.clear();
}

export interface ClinicMapping {
  externalId: string;
  name: string;
  medplumOrganizationId: string;
}

export async function listClinicMappings(): Promise<ClinicMapping[]> {
  const rows = await db
    .select({
      externalId: clinics.externalId,
      name: clinics.name,
      medplumOrganizationId: clinics.medplumOrganizationId,
    })
    .from(clinics)
    .orderBy(clinics.name);
  return rows
    .filter(
      (row): row is ClinicMapping => typeof row.medplumOrganizationId === "string",
    )
    .map((row) => ({ ...row, medplumOrganizationId: row.medplumOrganizationId }));
}

export async function ensureClinicMapping(input: {
  clinicId: string;
  name?: string;
  medplumOrganizationId?: string;
}): Promise<ClinicMapping> {
  const clinicId = input.clinicId.trim();
  const name = input.name?.trim() || clinicId;
  const providedOrganizationId = input.medplumOrganizationId?.trim();
  let organizationId: string | undefined;

  if (providedOrganizationId) {
    const organization = await medplum.readResource("Organization", providedOrganizationId);
    organizationId = organization.id;
  } else {
    organizationId = await resolveClinicOrganizationId(clinicId);
  }

  if (!organizationId) {
    const organization = await medplum.createResource<FhirOrganization>({
      resourceType: "Organization",
      active: true,
      name,
      identifier: [{ system: CLINIC_ID_SYSTEM, value: clinicId }],
    });
    organizationId = organization.id;
  }

  if (!organizationId) {
    throw APIError.medplum("Medplum did not return an organization id");
  }

  await db
    .insert(clinics)
    .values({
      externalId: clinicId,
      name,
      medplumOrganizationId: organizationId,
    })
    .onConflictDoUpdate({
      target: clinics.externalId,
      set: { name, medplumOrganizationId: organizationId },
    });

  invalidateClinicCache(clinicId);
  return { externalId: clinicId, name, medplumOrganizationId: organizationId };
}