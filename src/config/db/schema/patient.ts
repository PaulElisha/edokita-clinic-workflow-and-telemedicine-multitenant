/** @format */
import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uuid, date } from "drizzle-orm/pg-core";
import { users } from "./user.ts";

export const patientProfiles = pgTable("patient_profiles", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  dateOfBirth: date("date_of_birth"),
  sex: text("sex"),
  countryCode: text("country_code").notNull().default("NG"),
  currency: text("currency").notNull().default("NGN"),
  medplumPatientId: text("medplum_patient_id"),
  medplumMembershipId: text("medplum_membership_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type PatientProfile = typeof patientProfiles.$inferSelect;
export type NewPatientProfile = typeof patientProfiles.$inferInsert;