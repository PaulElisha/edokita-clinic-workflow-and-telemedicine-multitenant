/** @format */

import { Transactional } from "@db/transaction.ts";
import type { MedplumContext } from "@medplum";
import type { ProjectMembership, Organization, HealthcareService } from "@medplum/fhirtypes";

import { z } from "zod";
import { countResources } from "@module/admin/helper.ts";
import { listMedplumUsers } from "@module/medplum/directory.ts";
import {
  ensureClinicMapping,
  listClinicMappings,
  type ClinicMapping,
} from "@module/medplum/tenant.ts";
import type { Result } from "@shared/types.ts";
import * as APIError from "@shared/error/APIError.ts";
import asError from "@shared/error/as-error.ts";
import { Medplum } from "@/env.ts";
import { medplum } from "@medplum";
import { createUserForStaff } from "@module/auth/helper.ts";
import { db } from "@db/db.ts";
import { staff } from "@db/schema/staff.ts";
import { users } from "@db/schema/user.ts";
import { clinics, departments, type Department, type NewDepartment } from "@db/schema/clinic.ts";
import { eq, count, sql } from "drizzle-orm";

interface AdminStats {
  patients: number;
  practitioners: number;
  appointments: number;
  encounters: number;
  conditions: number;
  medications: number;
}

interface PlatformStats {
  totalClinics: number;
  totalUsers: number;
  totalPatients: number;
  totalAppointments: number;
  totalStaff: number;
  activeClinics: number;
}

type AdminUser = Record<string, unknown>;

type AdminFacility = Record<string, unknown>;

export const clinicBodySchema = z.object({
  clinicId: z.string().min(1),
  name: z.string().min(1).optional(),
  medplumOrganizationId: z.string().min(1).optional(),
});
export type ClinicBody = z.infer<typeof clinicBodySchema>;

export const createClinicSchema = z.object({
  name: z.string().min(1),
  externalId: z.string().min(1),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().length(2).default("NG"),
  currency: z.string().length(3).default("NGN"),
  operatingHoursStart: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).default("09:00"),
  operatingHoursEnd: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).default("17:00"),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  departments: z.array(z.object({
    name: z.string().min(1),
    description: z.string().optional(),
  })).optional(),
});
export type CreateClinicInput = z.infer<typeof createClinicSchema>;

export const inviteClinicAdminSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.email().toLowerCase(),
  npi: z.string().optional(),
});
export type InviteClinicAdminInput = z.infer<typeof inviteClinicAdminSchema>;

export class AdminService {
  static stats = async (ctx: MedplumContext): Promise<Result<AdminStats>> => {
    const [
      patients,
      practitioners,
      appointments,
      encounters,
      conditions,
      medications,
    ] = await Promise.all([
      countResources(ctx, "Patient"),
      countResources(ctx, "Practitioner"),
      countResources(ctx, "Appointment"),
      countResources(ctx, "Encounter"),
      countResources(ctx, "Condition"),
      countResources(ctx, "MedicationRequest"),
    ]);

    const err =
      patients[1] ??
      practitioners[1] ??
      appointments[1] ??
      encounters[1] ??
      conditions[1] ??
      medications[1];
    if (err) return [null, err];

    return [
      {
        patients: patients[0] as number,
        practitioners: practitioners[0] as number,
        appointments: appointments[0] as number,
        encounters: encounters[0] as number,
        conditions: conditions[0] as number,
        medications: medications[0] as number,
      },
      null,
    ];
  };

  static users = async (): Promise<Result<AdminUser[]>> => {
    try {
      const usersList = await listMedplumUsers();
      return [usersList as unknown as AdminUser[], null];
    } catch (e) {
      return [null, asError(e, "listMedplumUsers")];
    }
  };

  static facilities = async (ctx: MedplumContext): Promise<Result<AdminFacility[]>> => {
    try {
      const facilities = await ctx.client.searchResources("Organization", {
        _count: 200,
      });
      return [facilities as unknown as AdminFacility[], null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static listClinics = async (): Promise<Result<ClinicMapping[]>> => {
    try {
      return [await listClinicMappings(), null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static upsertClinic = async (
    input: ClinicBody,
  ): Promise<Result<ClinicMapping>> => {
    try {
      return [await ensureClinicMapping(input), null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static createClinic = async (
    input: CreateClinicInput,
  ): Promise<Result<{ clinic: typeof clinics.$inferSelect; departments: Department[] }>> => {
    try {
      // 1. Create Organization in Medplum
      const organization = await medplum.createResource<Organization>({
        resourceType: "Organization",
        active: true,
        name: input.name,
        address: input.address ? [
          {
            use: "work",
            line: [input.address],
            city: input.city,
            state: input.state,
            country: input.country,
          },
        ] : undefined,
        telecom: input.phone ? [
          { system: "phone", value: input.phone, use: "work" },
        ] : undefined,
        identifier: [
          { system: "urn:e-dokita:clinic", value: input.externalId },
        ],
      });

      const organizationId = organization.id;
      if (!organizationId) {
        return [null, APIError.medplum("Medplum did not return an organization id")];
      }

      // 2. Save clinic to PostgreSQL
      const [clinic] = await db
        .insert(clinics)
        .values({
          externalId: input.externalId,
          name: input.name,
          medplumOrganizationId: organizationId,
          address: input.address,
          city: input.city,
          state: input.state,
          country: input.country,
          currency: input.currency,
          operatingHoursStart: input.operatingHoursStart,
          operatingHoursEnd: input.operatingHoursEnd,
          phone: input.phone,
          email: input.email,
          isActive: true,
        })
        .returning();

      // 3. Create HealthcareService for each department
      const createdDepartments: Department[] = [];
      if (input.departments && input.departments.length > 0) {
        for (const dept of input.departments) {
          const healthcareService = await medplum.createResource<HealthcareService>({
            resourceType: "HealthcareService",
            active: true,
            name: dept.name,
            providedBy: { reference: `Organization/${organizationId}` },
            category: [
              {
                coding: [
                  {
                    system: "http://terminology.hl7.org/CodeSystem/service-type",
                    code: dept.name.toLowerCase(),
                    display: dept.name,
                  },
                ],
              },
            ],
            location: [{ reference: `Organization/${organizationId}` }],
            meta: {
              accounts: [{ reference: `Organization/${organizationId}` }],
            },
          });

          const [createdDept] = await db
            .insert(departments)
            .values({
              clinicId: clinic.id,
              name: dept.name,
              description: dept.description,
              medplumHealthcareServiceId: healthcareService.id,
              isActive: true,
            })
            .returning();

          createdDepartments.push(createdDept);
        }
      }

      return [{ clinic, departments: createdDepartments }, null];
    } catch (e) {
      return [null, asError(e, "createClinic")];
    }
  };

  static getPlatformStats = async (): Promise<Result<PlatformStats>> => {
    try {
      const [
        totalClinics,
        totalUsers,
        totalPatients,
        totalAppointments,
        totalStaff,
        activeClinics,
      ] = await Promise.all([
        db.select({ count: count() }).from(clinics),
        db.select({ count: count() }).from(users),
        db.select({ count: count() }).from(sql`${users} WHERE ${users.accountType} = 'patient'`),
        db.select({ count: count() }).from(sql`appointment_bookings`),
        db.select({ count: count() }).from(staff),
        db.select({ count: count() }).from(sql`${clinics} WHERE ${clinics.isActive} = true`),
      ]);

      return [
        {
          totalClinics: totalClinics[0]?.count || 0,
          totalUsers: totalUsers[0]?.count || 0,
          totalPatients: totalPatients[0]?.count || 0,
          totalAppointments: totalAppointments[0]?.count || 0,
          totalStaff: totalStaff[0]?.count || 0,
          activeClinics: activeClinics[0]?.count || 0,
        },
        null,
      ];
    } catch (e) {
      return [null, asError(e, "getPlatformStats")];
    }
  };

static inviteClinicAdmin = async (
    clinicId: string,
    data: InviteClinicAdminInput,
  ): Promise<Result<{ practitionerId: string; membershipId: string; practitionerRoleId: string }>> => {
  try {
      // 1. Resolve the clinic's Medplum Organization ID
      const clinic = await db
        .select()
        .from(clinics)
        .where(eq(clinics.externalId, clinicId))
        .limit(1);

      if (!clinic[0]?.medplumOrganizationId) {
        throw APIError.notFound("Clinic not provisioned in Medplum");
      }

      const organizationId = clinic[0].medplumOrganizationId;

      // 2. Invite the Practitioner with %organization bound immediately
      const membership = await medplum.post<ProjectMembership>(
        `/admin/projects/${Medplum.projectId}/invite`,
        {
          resourceType: "Practitioner",
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email.toLowerCase(),
          sendEmail: false,
          membership: {
            access: [
              {
                policy: { reference: `AccessPolicy/${Medplum.clinicManagerAccessPolicyId}` },
                parameter: [
                  {
                    name: "organization",
                    valueReference: { reference: `Organization/${organizationId}` },
                  },
                ],
              },
            ],
          },
        },
      );

      const profileRef = membership.profile?.reference;
      if (!profileRef) {
        throw APIError.internalServer("Invite did not return a profile reference");
      }
      const practitionerId = profileRef.split("/")[1];

      // 3. Update the Practitioner with identifiers (NPI, email, phone)
      const profile = await medplum.readResource("Practitioner", practitionerId);
      const identifiers = (profile.identifier ?? []).filter(
        (id) => id.system !== "urn:ietf:rfc:822" && id.system !== "http://hl7.org/fhir/sid/us-npi",
      );
      identifiers.push({ system: "urn:ietf:rfc:822", value: data.email });
      if (data.npi)
        identifiers.push({ system: "http://hl7.org/fhir/sid/us-npi", value: data.npi });

      const telecom = (profile.telecom ?? []).filter(
        (c) => c.system !== "email" && c.system !== "phone",
      );
      telecom.push({ system: "email", value: data.email, use: "work" });

      await medplum.updateResource({
        ...profile,
        id: practitionerId,
        identifier: identifiers,
        telecom,
      });

      // 4. Create PractitionerRole linking to Clinic
      const practitionerRole = await medplum.createResource({
        resourceType: "PractitionerRole",
        active: true,
        practitioner: { reference: profileRef },
        organization: { reference: `Organization/${organizationId}` },
        code: [{ text: "Clinic Manager" }],
        meta: { accounts: [{ reference: `Organization/${organizationId}` }] },
      });

      const practitionerRoleId = practitionerRole.id;

      // 5. Save to PostgreSQL
      await createUserForStaff({
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
      });

      const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, data.email.toLowerCase()))
        .limit(1);

      await db.insert(staff).values({
        userId: user.id,
        clinicId: clinic[0].id,
        staffRole: "clinic_manager",
        medplumPractitionerId: practitionerId,
        medplumMembershipId: membership.id!,
        medplumPractitionerRoleId: practitionerRoleId,
        status: "active",
      });

      return [{ practitionerId, membershipId: membership.id!, practitionerRoleId }, null];
    } catch (e) {
      return [null, asError(e, "inviteClinicAdmin")];
    }
  };
}