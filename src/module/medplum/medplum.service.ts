/** @format */

import {
  isOperationOutcome,
  OperationOutcomeError,
  type InviteRequest,
} from "@medplum/core";
import type { ProjectMembership } from "@medplum/fhirtypes";
import { Medplum } from "@/env.ts";
import { medplum, withTenantAccount } from "@medplum";
import type { RegisterInput } from "@module/auth/auth.service.ts";
import type { MedplumProvision } from "@module/user/helper.ts";
import * as APIError from "@shared/error/APIError.ts";
import asError from "@shared/error/as-error.ts";
import type { FhirPatient, FhirPractitioner } from "@shared/types/fhir.ts";
import type { Result } from "@shared/types.ts";
import {
  inviteToMedplum,
  extractProfileId,
  normalizeGender,
  EMAIL_SYSTEM_CONST,
  NPI_SYSTEM_CONST,
} from "@module/medplum/helper.ts";
import { z } from "zod";

export interface MedplumProvisionResult {
 link: MedplumProvision;
}

const provisionPatientSchema = z.object({
 email: z.email().toLowerCase(),
 firstName: z.string().min(1),
 lastName: z.string().min(1),
 phone: z.string().min(1),
 birthDate: z.string().min(1),
 gender: z.enum([
  "male",
  "female",
  "other",
  "unknown",
  "M",
  "F",
  "m",
  "f",
  "1",
  "2",
 ]),
});

const provisionStaffSchema = provisionPatientSchema.extend({
 npi: z.string().optional(),
});

type ProvisionPatientInput = z.infer<typeof provisionPatientSchema>;
type ProvisionStaffInput = z.infer<typeof provisionStaffSchema>;

export class MedplumService {
 async provisionPatient(
  input: ProvisionPatientInput,
 ): Promise<Result<MedplumProvisionResult>> {
  try {
   const email = input.email.toLowerCase();

   // 1. Check if patient already exists in Medplum
   const existingPatients = await medplum.searchResources("Patient", {
    email,
    _count: 1,
   });
   const existing = existingPatients[0];

   // 2. Invite/create Patient profile + ProjectMembership (Base Patient Policy, no %patient yet)
   const membership = await inviteToMedplum({
    resourceType: "Patient",
    firstName: input.firstName,
    lastName: input.lastName,
    email,
    sendEmail: false,
    upsert: true,
    profile: existing ? { reference: `Patient/${existing.id}` } : undefined,
    access: [
     { policy: { reference: `AccessPolicy/${Medplum.patientAccessPolicyId}` } },
    ],
   });

   const patientId = extractProfileId(membership, "Patient");

   // 3. Update Patient resource with demographics
   const profile = await medplum.readResource("Patient", patientId);
   const telecom = (profile.telecom ?? []).filter(
    (c) => c.system !== "email" && c.system !== "phone",
   );
   telecom.push({ system: "phone", value: input.phone, use: "home" });
   telecom.push({ system: "email", value: email, use: "home" });

   await medplum.updateResource<FhirPatient>(
    withTenantAccount(
     {
      ...profile,
      id: patientId,
      gender: normalizeGender(input.gender),
      birthDate: input.birthDate,
      telecom,
     },
     undefined,
    ),
   );

   // 4. Update membership to bind %patient parameter (now that profile exists)
   await medplum.updateResource<ProjectMembership>({
    ...membership,
    access: [
     {
      policy: { reference: `AccessPolicy/${Medplum.patientAccessPolicyId}` },
      parameter: [
       {
        name: "patient",
        valueReference: { reference: `Patient/${patientId}` },
       },
      ],
     },
    ],
   });

   return [{ link: { patientId, membershipId: membership.id! } }, null];
  } catch (e) {
   if (isOperationOutcome(e)) throw new OperationOutcomeError(e);
   return [null, asError(e, "provisionPatient")];
  }
 }

 async provisionStaff(
  input: ProvisionStaffInput,
 ): Promise<Result<MedplumProvisionResult>> {
  try {
   // 1. Invite/create Practitioner profile + ProjectMembership (Base Practitioner Policy, NO clinic)
   const membership = await inviteToMedplum({
    resourceType: "Practitioner",
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email.toLowerCase(),
    sendEmail: false,
    upsert: true,
    access: [
     {
      policy: {
       reference: `AccessPolicy/${Medplum.basePractitionerAccessPolicyId}`,
      },
     },
    ],
   });

   const practitionerId = extractProfileId(membership, "Practitioner");

   // 2. Update Practitioner with identifiers (NPI, email, phone) and qualification
   const profile = await medplum.readResource("Practitioner", practitionerId);
   const identifiers = (profile.identifier ?? []).filter(
    (id) => id.system !== EMAIL_SYSTEM_CONST && id.system !== NPI_SYSTEM_CONST,
   );
   identifiers.push({ system: EMAIL_SYSTEM_CONST, value: input.email });
   if (input.npi)
    identifiers.push({ system: NPI_SYSTEM_CONST, value: input.npi });

   const telecom = (profile.telecom ?? []).filter(
    (c) => c.system !== "email" && c.system !== "phone",
   );
   telecom.push({ system: "email", value: input.email, use: "work" });
   if (input.phone)
    telecom.push({ system: "phone", value: input.phone, use: "work" });

   const qualification = profile.qualification?.length
    ? profile.qualification
    : [
       {
        code: { text: "Healthcare Professional" },
       },
      ];

   await medplum.updateResource<FhirPractitioner>({
    ...profile,
    id: practitionerId,
    identifier: identifiers,
    telecom,
    qualification,
   });

return [{ link: { practitionerId, membershipId: membership.id! } }, null];
   } catch (e) {
    if (isOperationOutcome(e)) throw new OperationOutcomeError(e);
    return [null, asError(e, "provisionStaff")];
   }
  }

  async linkPatientToClinic(
    patientId: string,
    organizationId: string,
  ): Promise<Result<void>> {
    try {
      const patient = await medplum.readResource("Patient", patientId);

      const existingAccounts = patient.meta?.accounts ?? [];
      const newAccountRef = `Organization/${organizationId}`;

      if (existingAccounts.some((acc) => acc.reference === newAccountRef)) {
        return [undefined, null];
      }

      // Build cumulative accounts list
      const allAccounts = [...existingAccounts, { reference: newAccountRef }];

      // Call $set-accounts via direct POST to FHIR endpoint
      await medplum.post(
        `/fhir/R4/Patient/${patientId}/$set-accounts`,
        {
          resourceType: "Parameters",
          parameter: [
            ...allAccounts.map((acc) => ({
              name: "accounts",
              valueReference: { reference: acc.reference },
            })),
            { name: "propagate", valueBoolean: false },
          ],
        },
      );

      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "linkPatientToClinic")];
    }
  }
}

export const medplumService = new MedplumService();
export default medplumService;
