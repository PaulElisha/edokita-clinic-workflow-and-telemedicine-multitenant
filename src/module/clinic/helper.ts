/** @format */

import { db } from "@db/db.ts";
import { staff, type StaffRole, type StaffStatus } from "@db/schema/staff.ts";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import { eq, and } from "drizzle-orm";
import type { Staff } from "@module/user/helper.ts";
import { Medplum } from "@/env.ts";
import { medplum, withTenantAccount } from "@medplum";
import type { ProjectMembership, PractitionerRole } from "@medplum/fhirtypes";
import type { InviteRequest } from "@medplum/core";
import asError from "@shared/error/as-error.ts";

function toStaff(row: typeof staff.$inferSelect): Staff {
  return {
    id: row.id,
    userId: row.userId,
    clinicId: row.clinicId ?? null,
    departmentId: row.departmentId ?? null,
    locationId: row.locationId ?? null,
    staffRole: row.staffRole ?? null,
    medplumPractitionerId: row.medplumPractitionerId ?? null,
    medplumMembershipId: row.medplumMembershipId ?? null,
    medplumPractitionerRoleId: row.medplumPractitionerRoleId ?? null,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getStaffByClinic(
 userId: string,
 clinicId: string,
): Promise<Staff | null> {
 const [row] = await db
  .select()
  .from(staff)
  .where(and(eq(staff.userId, userId), eq(staff.clinicId, clinicId)))
  .limit(1);
 return row ? toStaff(row) : null;
}

export async function createStaff(
  userId: string,
  data: {
    staffRole?: StaffRole;
    clinicId?: string;
    departmentId?: string;
    locationId?: string;
    medplumPractitionerId?: string;
    medplumMembershipId?: string;
    status?: StaffStatus;
  },
): Promise<Result<Staff>> {
  const [row] = await db
    .insert(staff)
    .values({
      userId,
      clinicId: data.clinicId || null,
      departmentId: data.departmentId || null,
      locationId: data.locationId || null,
      staffRole: data.staffRole ?? null,
      medplumPractitionerId: data.medplumPractitionerId,
      medplumMembershipId: data.medplumMembershipId,
      status: data.status || "pending",
    })
    .returning();

  if (!row)
    return [null, APIError.internalServer("Failed to create staff record")];

  return [toStaff(row), null];
}

export async function updateStaffAffiliation(
  staffId: string,
  data: {
    clinicId: string;
    departmentId?: string;
    locationId?: string;
    medplumPractitionerRoleId: string;
    staffRole: StaffRole;
    status: StaffStatus;
  },
): Promise<Result<Staff>> {
  const [row] = await db
    .update(staff)
    .set({
      clinicId: data.clinicId,
      departmentId: data.departmentId || null,
      locationId: data.locationId || null,
      medplumPractitionerRoleId: data.medplumPractitionerRoleId,
      staffRole: data.staffRole,
      status: data.status,
    })
    .where(eq(staff.id, staffId))
    .returning();

  if (!row) return [null, APIError.notFound("Staff record not found")];

  return [toStaff(row), null];
}

export interface AffiliatePractitionerInput {
  practitionerId: string;
  membershipId?: string; // Base membership from registration (used to find practitioner)
  organizationId: string;
  departmentId?: string;
  locationId?: string;
  staffRole: StaffRole;
}

export interface PractitionerAffiliation {
 practitionerId: string;
 membershipId: string; // NEW clinic-specific membership
 practitionerRoleId: string;
}

function getPolicyIdForRole(role: StaffRole): string | undefined {
 switch (role) {
  case "doctor":
   return Medplum.doctorAccessPolicyId;
  case "nurse":
   return Medplum.nurseAccessPolicyId;
  case "receptionist":
   return Medplum.receptionistAccessPolicyId;
  case "lab_admin":
   return Medplum.labAdminAccessPolicyId;
  case "pharmacist":
   return Medplum.pharmacistAccessPolicyId;
  case "clinic_manager":
   return Medplum.clinicManagerAccessPolicyId;
  default:
   return undefined;
 }
}

async function createClinicMembership(
 practitionerId: string,
 organizationId: string,
 policyId: string,
): Promise<ProjectMembership> {
 // Create a new membership for this clinic organization
 // Using invite API with forceNewMembership to create separate membership per clinic
 const result = await medplum.invite(Medplum.projectId, {
  resourceType: "Practitioner",
  firstName: "",
  lastName: "",
  email: "",
  sendEmail: false,
  upsert: true,
  profile: { reference: `Practitioner/${practitionerId}` },
  access: [
   {
    policy: { reference: `AccessPolicy/${policyId}` },
    parameter: [
     {
      name: "organization",
      valueReference: { reference: `Organization/${organizationId}` },
     },
    ],
   },
  ],
  forceNewMembership: true,
 } as InviteRequest & { profile?: { reference: string } });

 if (result.resourceType === "OperationOutcome") {
  throw new Error(`Medplum invite failed: ${JSON.stringify(result)}`);
 }

 return result;
}

export async function affiliatePractitionerWithClinic(
  input: AffiliatePractitionerInput,
): Promise<Result<PractitionerAffiliation>> {
  try {
    const policyId = getPolicyIdForRole(input.staffRole);
    if (!policyId) {
      return [
        null,
        APIError.internalServer(
          `Medplum access policy not configured for role: ${input.staffRole}`,
        ),
      ];
    }

    // 1. Create NEW membership for this clinic organization (multi-clinic support)
    // We don't use input.membershipId - we create a fresh membership per clinic
    const membership = await createClinicMembership(
      input.practitionerId,
      input.organizationId,
      policyId,
    );
    const newMembershipId = membership.id;
    if (!newMembershipId) {
      return [null, APIError.medplum("Failed to create clinic membership")];
    }

    // 2. Create PractitionerRole (link Practitioner → Organization + Location + Department)
    const organizationReference = `Organization/${input.organizationId}`;
    const existingRoles = await medplum.searchResources("PractitionerRole", {
      practitioner: `Practitioner/${input.practitionerId}`,
      organization: organizationReference,
      _count: 1,
    });

    let practitionerRoleId = existingRoles[0]?.id;
    if (!practitionerRoleId) {
      const created = await medplum.createResource<PractitionerRole>(
        withTenantAccount(
          {
            resourceType: "PractitionerRole",
            active: true,
            practitioner: { reference: `Practitioner/${input.practitionerId}` },
            organization: { reference: organizationReference },
            code: [{ text: input.staffRole }],
            ...(input.locationId
              ? { location: [{ reference: `Location/${input.locationId}` }] }
              : {}),
            ...(input.departmentId
              ? {
                  healthcareService: [
                    { reference: `HealthcareService/${input.departmentId}` },
                  ],
                }
              : {}),
          },
          organizationReference,
        ),
      );
      practitionerRoleId = created.id;
    }

    if (!practitionerRoleId) {
      return [
        null,
        APIError.medplum("Medplum did not return a PractitionerRole identifier"),
      ];
    }

    return [
      {
        practitionerId: input.practitionerId,
        membershipId: newMembershipId,
        practitionerRoleId,
      },
      null,
    ];
  } catch (e) {
    return [null, asError(e, "affiliatePractitionerWithClinic")];
  }
}
