/** @format */

import { db as defaultDb } from "@db/db.ts";
import type { DbClient } from "@db/transaction.ts";
import {
 accountTypeSchema,
 type AccountType,
 type StaffRole,
} from "@db/schema/role.ts";
import { users } from "@db/schema/user.ts";
import { staff } from "@db/schema/staff.ts";
import { patientProfiles } from "@db/schema/patient.ts";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import { setDefined } from "@shared/util/object.ts";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

type UserRow = typeof users.$inferSelect;
type StaffRow = typeof staff.$inferSelect;
type PatientProfileRow = typeof patientProfiles.$inferSelect;

const medplumLinkSchema = z.object({
 patientId: z.string().optional(),
 practitionerId: z.string().optional(),
 membershipId: z.string().optional(),
 practitionerRoleId: z.string().optional(),
});

const medplumProvisionSchema = medplumLinkSchema.pick({
 patientId: true,
 practitionerId: true,
 membershipId: true,
});
export type MedplumProvision = z.infer<typeof medplumProvisionSchema>;

const staffRoleEnum = z.enum([
 "doctor",
 "nurse",
 "receptionist",
 "lab_admin",
 "pharmacist",
 "clinic_manager",
 "admin",
 "lab",
]);

export const staffSchema = z.object({
  id: z.string(),
  userId: z.string(),
  clinicId: z.string().nullable(),
  departmentId: z.string().nullable(),
  locationId: z.string().nullable(),
  staffRole: staffRoleEnum.nullable(),
  medplumPractitionerId: z.string().nullable(),
  medplumMembershipId: z.string().nullable(),
  medplumPractitionerRoleId: z.string().nullable(),
  status: z.string(),
  createdAt: z.string(),
});
export type Staff = z.infer<typeof staffSchema>;

export const patientProfileSchema = z.object({
 id: z.string(),
 userId: z.string(),
 fullName: z.string(),
 dateOfBirth: z.string().optional(),
 sex: z.string().optional(),
 countryCode: z.string(),
 currency: z.string(),
 medplumPatientId: z.string().optional(),
 medplumMembershipId: z.string().optional(),
 createdAt: z.string(),
});
export type PatientProfile = z.infer<typeof patientProfileSchema>;

const userSchema = z.object({
 id: z.string(),
 email: z.string().email(),
 passwordHash: z.string(),
 accountType: accountTypeSchema,
 firstName: z.string(),
 lastName: z.string(),
 medplum: medplumLinkSchema,
 sessionEpoch: z.number().int(),
 createdAt: z.string(),
});
export type User = z.infer<typeof userSchema>;

const publicUserSchema = userSchema.omit({ passwordHash: true });
export type PublicUser = z.infer<typeof publicUserSchema>;

export const authUserSchema = publicUserSchema.extend({
 userId: z.string(),
 activeStaff: staffSchema.optional(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

const createUserSchema = userSchema
 .omit({ id: true, createdAt: true, sessionEpoch: true })
 .extend({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
 });
export type CreateUserInput = z.infer<typeof createUserSchema>;

const updateUserSchema = createUserSchema
 .pick({ firstName: true, lastName: true })
 .partial();
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export { updateUserSchema };

function toUser(row: UserRow): User {
 return {
  id: row.id,
  email: row.email,
  passwordHash: row.passwordHash,
  accountType: row.accountType,
  firstName: row.firstName,
  lastName: row.lastName,
  medplum: {
   patientId: row.medplumPatientId ?? undefined,
   practitionerId: undefined,
   membershipId: row.medplumMembershipId ?? undefined,
   practitionerRoleId: undefined,
  },
  sessionEpoch: row.sessionEpoch,
  createdAt: row.createdAt.toISOString(),
 };
}

function toStaff(row: StaffRow): Staff {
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

function toPatientProfile(row: PatientProfileRow): PatientProfile {
 return {
  id: row.id,
  userId: row.userId,
  fullName: row.fullName,
  dateOfBirth: row.dateOfBirth ?? undefined,
  sex: row.sex ?? undefined,
  countryCode: row.countryCode,
  currency: row.currency,
  medplumPatientId: row.medplumPatientId ?? undefined,
  medplumMembershipId: row.medplumMembershipId ?? undefined,
  createdAt: row.createdAt.toISOString(),
 };
}

export async function findUserByEmail(
 email: string,
 db: DbClient = defaultDb,
): Promise<Result<User>> {
 const [row] = await db
  .select()
  .from(users)
  .where(eq(users.email, email.toLowerCase()))
  .limit(1);

 if (!row) return [null, APIError.notFound("User not found")];

 return [toUser(row), null];
}

async function findUserRecordById(
 id: string,
 db: DbClient = defaultDb,
): Promise<Result<User>> {
 const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);

 if (!row) return [null, APIError.notFound("User not found")];

 return [toUser(row), null];
}

export async function findUserById(
 id: string,
 db: DbClient = defaultDb,
): Promise<Result<PublicUser>> {
 const [user, err] = await findUserRecordById(id, db);
 if (err || !user) return [null, err];
 const { passwordHash: _passwordHash, ...publicUser } = user;
 return [publicUser, null];
}

export async function findUserByIdWithPassword(
 id: string,
 db: DbClient = defaultDb,
): Promise<Result<User>> {
 return findUserRecordById(id, db);
}

export async function findUserByPatientId(
 patientId: string,
): Promise<Result<User>> {
 const [row] = await defaultDb
  .select()
  .from(users)
  .where(eq(users.medplumPatientId, patientId))
  .limit(1);
 if (!row) return [null, APIError.notFound("User not found")];
 return [toUser(row), null];
}

export async function findUserByPractitionerId(
 practitionerId: string,
): Promise<Result<User>> {
 const [staffRow] = await defaultDb
  .select({ user: users, staff: staff })
  .from(staff)
  .innerJoin(users, eq(staff.userId, users.id))
  .where(eq(staff.medplumPractitionerId, practitionerId))
  .limit(1);
 if (!staffRow) return [null, APIError.notFound("User not found")];
 return [toUser(staffRow.user), null];
}

export async function findUserNamesByPractitionerIds(
 ids: string[],
): Promise<Map<string, string>> {
 const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
 if (unique.length === 0) return new Map();
 const rows = await defaultDb
  .select({
   practitionerId: staff.medplumPractitionerId,
   firstName: users.firstName,
   lastName: users.lastName,
  })
  .from(staff)
  .innerJoin(users, eq(staff.userId, users.id))
  .where(inArray(staff.medplumPractitionerId, unique));
 return new Map(
  rows
   .filter((r): r is typeof r & { practitionerId: string } =>
    Boolean(r.practitionerId),
   )
   .map((r) => [
    r.practitionerId,
    [r.firstName, r.lastName].filter(Boolean).join(" ").trim(),
   ]),
 );
}

export async function findUserPractitionerId(
 userId: string,
): Promise<Result<string>> {
 const [user, err] = await findUserById(userId);
 if (err || !user) return [null, err];
 const staffRecord = await getActiveStaff(userId);
 if (!staffRecord || !staffRecord.medplumPractitionerId) {
  return [
   null,
   APIError.badRequest(
    "Your account is not linked to a Medplum practitioner record",
   ),
  ];
 }
 return [staffRecord.medplumPractitionerId, null];
}

export async function getActiveStaff(
 userId: string,
 db: DbClient = defaultDb,
): Promise<Staff | null> {
 const [row] = await db
  .select()
  .from(staff)
  .where(and(eq(staff.userId, userId), eq(staff.status, "active")))
  .limit(1);
 return row ? toStaff(row) : null;
}

export async function createUser(
 input: CreateUserInput,
 db: DbClient = defaultDb,
): Promise<Result<User>> {
 const email = input.email.toLowerCase();
 const [existing] = await findUserByEmail(email, db);
 if (existing) {
  return [null, APIError.conflict("A user with this email already exists")];
 }

 const [row] = await db
  .insert(users)
  .values({
   email,
   passwordHash: input.passwordHash,
   accountType: input.accountType,
   firstName: input.firstName,
   lastName: input.lastName,
   medplumPatientId: input.medplum.patientId,
   medplumMembershipId: input.medplum.membershipId,
  })
  .returning();

 if (!row) return [null, APIError.internalServer("Failed to create user")];

 return [toUser({ ...row, accountType: input.accountType }), null];
}

export async function updateStaffAffiliation(
 staffId: string,
 data: {
  clinicId: string;
  departmentId?: string;
  medplumPractitionerRoleId: string;
  staffRole: StaffRole;
  status: "pending" | "active" | "inactive";
 },
 db: DbClient = defaultDb,
): Promise<Result<Staff>> {
 const [row] = await db
  .update(staff)
  .set({
   clinicId: data.clinicId,
   departmentId: data.departmentId || null,
   medplumPractitionerRoleId: data.medplumPractitionerRoleId,
   staffRole: data.staffRole,
   status: data.status,
  })
  .where(eq(staff.id, staffId))
  .returning();

 if (!row) return [null, APIError.notFound("Staff record not found")];

 return [toStaff(row), null];
}

export async function findPatientProfileByUserId(
 userId: string,
): Promise<Result<PatientProfile>> {
 const [row] = await defaultDb
  .select()
  .from(patientProfiles)
  .where(eq(patientProfiles.userId, userId))
  .limit(1);
 if (!row) return [null, APIError.notFound("Patient profile not found")];
 return [toPatientProfile(row), null];
}

export async function updateUser(
 id: string,
 input: UpdateUserInput,
): Promise<Result<PublicUser>> {
 const patch: Partial<UserRow> = {};
 const set = setDefined(patch);
 set("firstName", input.firstName);
 set("lastName", input.lastName);
 return applyUserPatch(id, patch);
}

export async function updatePasswordHash(
 id: string,
 passwordHash: string,
 db: DbClient = defaultDb,
): Promise<Result<void>> {
 const [row] = await db
  .update(users)
  .set({ passwordHash })
  .where(eq(users.id, id))
  .returning({ id: users.id });
 if (!row) return [null, APIError.notFound("User not found")];
 return [undefined, null];
}

export async function bumpSessionEpoch(
 id: string,
 db: DbClient = defaultDb,
): Promise<Result<void>> {
 const [row] = await db
  .update(users)
  .set({ sessionEpoch: sql`${users.sessionEpoch} + 1` })
  .where(eq(users.id, id))
  .returning({ id: users.id });
 if (!row) return [null, APIError.notFound("User not found")];
 return [undefined, null];
}

async function applyUserPatch(
 id: string,
 patch: Partial<UserRow>,
 db: DbClient = defaultDb,
): Promise<Result<PublicUser>> {
 if (Object.keys(patch).length === 0) return findUserById(id, db);

 const [row] = await db
  .update(users)
  .set(patch)
  .where(eq(users.id, id))
  .returning({ id: users.id });

 if (!row) return [null, APIError.notFound("User not found")];

 return findUserById(id, db);
}
