/** @format */

import { Transactional } from "@db/transaction.ts";
import { db } from "@db/db.ts";
import { findUserByEmail } from "@module/user/helper.ts";
import {
 getStaffByClinic,
 updateStaffAffiliation,
 createStaff,
 affiliatePractitionerWithClinic,
} from "@module/clinic/helper.ts";
import { resolveClinicOrganizationId } from "@shared/helpers/clinic.ts";
import type { Result } from "@shared/types.ts";
import * as APIError from "@shared/error/APIError.ts";
import asError from "@shared/error/as-error.ts";
import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { staff } from "@db/schema/staff.ts";
import { type StaffRole, type StaffStatus } from "@db/schema/role.ts";
import type { Staff } from "@module/user/helper.ts";

export const clinicAdminStaffParamsSchema = z.object({
 clinicId: z.string().min(1),
});
export type ClinicAdminStaffParams = z.infer<
 typeof clinicAdminStaffParamsSchema
>;

export const clinicAdminStaffInviteSchema = z.object({
 email: z.email().toLowerCase(),
 departmentId: z.string().min(1).optional(),
 locationId: z.string().min(1).optional(),
 staffRole: z.enum([
  "doctor",
  "nurse",
  "receptionist",
  "lab_admin",
  "pharmacist",
  "clinic_manager",
 ]),
});
export type ClinicAdminStaffInviteInput = z.infer<
 typeof clinicAdminStaffInviteSchema
>;

export const clinicAdminStaffUpdateSchema = z.object({
 departmentId: z.string().min(1).optional(),
 locationId: z.string().min(1).optional(),
 staffRole: z
  .enum([
   "doctor",
   "nurse",
   "receptionist",
   "lab_admin",
   "pharmacist",
   "clinic_manager",
  ])
  .optional(),
 status: z.enum(["active", "inactive"]).optional(),
});
export type ClinicAdminStaffUpdateInput = z.infer<
 typeof clinicAdminStaffUpdateSchema
>;

export interface ClinicStaffAffiliation {
 userId: string;
 clinicId: string;
 practitionerId: string;
 membershipId: string;
 practitionerRoleId: string;
 staffId: string;
}

export class ClinicAdminService {
 @Transactional()
 static async inviteStaff(
  clinicId: string,
  input: ClinicAdminStaffInviteInput,
 ): Promise<Result<ClinicStaffAffiliation>> {
  try {
   const [user, userErr] = await findUserByEmail(input.email);
   if (userErr || !user) return [null, userErr];
   if (user.accountType === "patient") {
    return [
     null,
     APIError.badRequest("Patients cannot be invited as clinic staff"),
    ];
   }
   if (!user.medplum.practitionerId) {
    return [
     null,
     APIError.badRequest("User is not linked to a Medplum practitioner"),
    ];
   }

   const existingStaff = await getStaffByClinic(user.id, clinicId);
   if (existingStaff) {
    return [
     null,
     APIError.conflict("User is already affiliated with this clinic"),
    ];
   }

   const organizationId = await resolveClinicOrganizationId(clinicId);
   if (!organizationId) {
    return [null, APIError.notFound("Clinic not found")];
   }

   const [affiliation, affiliationErr] = await affiliatePractitionerWithClinic({
    practitionerId: user.medplum.practitionerId,
    membershipId: user.medplum.membershipId,
    organizationId,
    departmentId: input.departmentId,
    locationId: input.locationId,
    staffRole: input.staffRole,
   });
   if (affiliationErr || !affiliation) return [null, affiliationErr];

   // Check if staff record already exists (pending)
   const pendingStaff = await db
    .select()
    .from(staff)
    .where(and(eq(staff.userId, user.id), eq(staff.clinicId, clinicId)))
    .limit(1);

   let staffRecord: Staff | undefined;
   if (pendingStaff[0]) {
    staffRecord = {
     id: pendingStaff[0].id,
     userId: pendingStaff[0].userId,
     clinicId: pendingStaff[0].clinicId ?? null,
     departmentId: pendingStaff[0].departmentId ?? null,
     locationId: pendingStaff[0].locationId ?? null,
     staffRole: pendingStaff[0].staffRole ?? null,
     medplumPractitionerId: pendingStaff[0].medplumPractitionerId ?? null,
     medplumMembershipId: pendingStaff[0].medplumMembershipId ?? null,
     medplumPractitionerRoleId:
      pendingStaff[0].medplumPractitionerRoleId ?? null,
     status: pendingStaff[0].status as StaffStatus,
     createdAt: pendingStaff[0].createdAt.toISOString(),
    };
   }
   if (staffRecord) {
    // Update existing pending staff
    const [updated, updateErr] = await updateStaffAffiliation(staffRecord.id, {
     clinicId,
     departmentId: input.departmentId,
     locationId: input.locationId,
     medplumPractitionerRoleId: affiliation.practitionerRoleId,
     staffRole: input.staffRole,
     status: "active" as StaffStatus,
    });
    if (updateErr || !updated) return [null, updateErr];
    staffRecord = updated;
   } else {
    // Create new staff record
    const [created, staffErr] = await createStaff(user.id, {
     staffRole: input.staffRole,
     clinicId,
     departmentId: input.departmentId,
     locationId: input.locationId,
     medplumPractitionerId: user.medplum.practitionerId,
     medplumMembershipId: affiliation.membershipId,
     status: "active" as StaffStatus,
    });
    if (staffErr || !created) return [null, staffErr];
    staffRecord = created;
   }

   // staffRecord is guaranteed to be defined here (both branches assign it)
   const finalStaffRecord = staffRecord!;

   return [
    {
     userId: user.id,
     clinicId,
     practitionerId: affiliation.practitionerId,
     membershipId: affiliation.membershipId,
     practitionerRoleId: affiliation.practitionerRoleId,
     staffId: finalStaffRecord.id,
    },
    null,
   ];
  } catch (e) {
   return [null, asError(e, "inviteClinicStaff")];
  }
 }

 static async listStaff(clinicId: string): Promise<Result<Staff[]>> {
  try {
   const rows = await db
    .select()
    .from(staff)
    .where(eq(staff.clinicId, clinicId));
   const staffList = rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    clinicId: row.clinicId ?? null,
    departmentId: row.departmentId ?? null,
    locationId: row.locationId ?? null,
    staffRole: row.staffRole ?? null,
    medplumPractitionerId: row.medplumPractitionerId ?? null,
    medplumMembershipId: row.medplumMembershipId ?? null,
    medplumPractitionerRoleId: row.medplumPractitionerRoleId ?? null,
    status: row.status as StaffStatus,
    createdAt: row.createdAt.toISOString(),
   }));
   return [staffList, null];
  } catch (e) {
   return [null, asError(e, "listClinicStaff")];
  }
 }

 @Transactional()
 static async updateStaff(
  clinicId: string,
  staffId: string,
  input: ClinicAdminStaffUpdateInput,
 ): Promise<Result<Staff>> {
  try {
   const [existing] = await db
    .select()
    .from(staff)
    .where(and(eq(staff.id, staffId), eq(staff.clinicId, clinicId)))
    .limit(1);

   if (!existing) {
    return [null, APIError.notFound("Staff member not found in this clinic")];
   }

   // If staffRole is being updated, we need to update Medplum membership
   if (input.staffRole && input.staffRole !== existing.staffRole) {
    const organizationId = await resolveClinicOrganizationId(clinicId);
    if (!organizationId) {
     return [null, APIError.notFound("Clinic not found")];
    }

    const { Medplum } = await import("@/env.ts");
    const { medplum } = await import("@medplum");

    const policyId = (() => {
     switch (input.staffRole) {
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
    })();

    if (policyId && existing.medplumMembershipId) {
     // Update the ProjectMembership with new policy
     const membership = await medplum.readResource(
      "ProjectMembership",
      existing.medplumMembershipId,
     );
     await medplum.updateResource({
      ...membership,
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
     });
    }

    // Update PractitionerRole
    if (existing.medplumPractitionerRoleId) {
     const practitionerRole = await medplum.readResource(
      "PractitionerRole",
      existing.medplumPractitionerRoleId,
     );
     const updates = {
      ...practitionerRole,
      resourceType: "PractitionerRole" as const,
      id: existing.medplumPractitionerRoleId,
      code: [{ text: input.staffRole ?? existing.staffRole }],
     };
     if (input.departmentId !== undefined) {
      updates.healthcareService = input.departmentId
       ? [{ reference: `HealthcareService/${input.departmentId}` }]
       : [];
     }
     if (input.locationId !== undefined) {
      updates.location = input.locationId
       ? [{ reference: `Location/${input.locationId}` }]
       : [];
     }
     await medplum.updateResource(updates);
    }
   }

   const [updated] = await db
    .update(staff)
    .set({
     departmentId: input.departmentId ?? existing.departmentId,
     locationId: input.locationId ?? existing.locationId,
     staffRole: input.staffRole ?? existing.staffRole,
     status: input.status ?? existing.status,
    })
    .where(eq(staff.id, staffId))
    .returning();

   if (!updated) {
    return [null, APIError.notFound("Staff member not found")];
   }

   return [
    {
     id: updated.id,
     userId: updated.userId,
     clinicId: updated.clinicId ?? null,
     departmentId: updated.departmentId ?? null,
     locationId: updated.locationId ?? null,
     staffRole: updated.staffRole ?? null,
     medplumPractitionerId: updated.medplumPractitionerId ?? null,
     medplumMembershipId: updated.medplumMembershipId ?? null,
     medplumPractitionerRoleId: updated.medplumPractitionerRoleId ?? null,
     status: updated.status as StaffStatus,
     createdAt: updated.createdAt.toISOString(),
    },
    null,
   ];
  } catch (e) {
   return [null, asError(e, "updateClinicStaff")];
  }
 }

 @Transactional()
 static async removeStaff(
  clinicId: string,
  staffId: string,
 ): Promise<Result<void>> {
  try {
   const [existing] = await db
    .select()
    .from(staff)
    .where(and(eq(staff.id, staffId), eq(staff.clinicId, clinicId)))
    .limit(1);

   if (!existing) {
    return [null, APIError.notFound("Staff member not found in this clinic")];
   }

   // Deactivate in Medplum - update membership to remove access
   if (existing.medplumMembershipId) {
    const { medplum } = await import("@medplum");
    const membership = await medplum.readResource(
     "ProjectMembership",
     existing.medplumMembershipId,
    );
    await medplum.updateResource({
     ...membership,
     access: [],
    });
   }

   // Deactivate PractitionerRole
   if (existing.medplumPractitionerRoleId) {
    const { medplum } = await import("@medplum");
    const practitionerRole = await medplum.readResource(
     "PractitionerRole",
     existing.medplumPractitionerRoleId,
    );
    await medplum.updateResource({
     ...practitionerRole,
     active: false,
    });
   }

   // Update status to inactive in DB
   await db
    .update(staff)
    .set({ status: "inactive" })
    .where(eq(staff.id, staffId));

   return [undefined, null];
  } catch (e) {
   return [null, asError(e, "removeClinicStaff")];
  }
 }
}
