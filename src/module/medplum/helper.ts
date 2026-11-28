/** @format */

import {
 isOperationOutcome,
 OperationOutcomeError,
 type InviteRequest,
} from "@medplum/core";
import type { ProjectMembership } from "@medplum/fhirtypes";
import { Medplum } from "@/env.ts";
import { medplum } from "@medplum";
import * as APIError from "@shared/error/APIError.ts";

export interface InviteRequestWithProfile extends InviteRequest {
 profile?: { reference: string };
}

const EMAIL_SYSTEM = "urn:e-dokita:email";
const NPI_SYSTEM = "http://hl7.org/fhir/sid/us-npi";

export async function inviteToMedplum(
 body: InviteRequestWithProfile,
): Promise<ProjectMembership> {
 const result = await medplum.invite(Medplum.projectId, body as InviteRequest);
 if (isOperationOutcome(result)) throw new OperationOutcomeError(result);
 return result;
}

export function extractProfileId(
 membership: ProjectMembership,
 resourceType: string,
): string {
 const id = membership.profile?.reference?.split("/")[1];
 if (!id) {
  throw APIError.medplum(
   `Medplum did not return the provisioned ${resourceType} identifier`,
  );
 }
 return id;
}

export function normalizeGender(
 value: string,
): "male" | "female" | "other" | "unknown" {
 switch (value?.toLowerCase()) {
  case "male":
  case "m":
  case "1":
   return "male";
  case "female":
  case "f":
  case "2":
   return "female";
  case "other":
   return "other";
  default:
   return "unknown";
 }
}

export const EMAIL_SYSTEM_CONST = EMAIL_SYSTEM;
export const NPI_SYSTEM_CONST = NPI_SYSTEM;
