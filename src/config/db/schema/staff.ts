/** @format */
import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uuid, integer } from "drizzle-orm/pg-core";
import { users } from "./user.ts";
import { clinics } from "./clinic.ts";

export const STAFF_ROLES = [
  "doctor",
  "nurse",
  "receptionist",
  "lab_admin",
  "pharmacist",
  "clinic_manager",
  "admin",
  "lab",
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const STAFF_STATUSES = ["pending", "active", "inactive"] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

export const staff = pgTable("staff", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id")
    .references(() => clinics.id, { onDelete: "cascade" }),
  departmentId: uuid("department_id"),
  locationId: uuid("location_id"),
  staffRole: text("staff_role").$type<StaffRole>(),
  // Consultation fees in minor units (kobo, cents) for telemedicine
  consultationFeeNgn: integer("consultation_fee_ngn"),
  consultationFeeCad: integer("consultation_fee_cad"),
  consultationFeeUsd: integer("consultation_fee_usd"),
  medplumPractitionerId: text("medplum_practitioner_id"),
  medplumMembershipId: text("medplum_membership_id"),
  medplumPractitionerRoleId: text("medplum_practitioner_role_id"),
  status: text("status").$type<StaffStatus>().notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Staff = typeof staff.$inferSelect;
export type NewStaff = typeof staff.$inferInsert;