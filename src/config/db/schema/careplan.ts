/** @format */

import { sql } from "drizzle-orm";
import { pgTable, uuid, text, timestamp, jsonb, integer, boolean } from "drizzle-orm/pg-core";
import { patientProfiles } from "./patient.ts";
import { staff } from "./staff.ts";
import { clinics } from "./clinic.ts";

export const episodesOfCare = pgTable("episodes_of_care", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patientProfiles.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  managingPractitionerId: uuid("managing_practitioner_id").references(() => staff.id, { onDelete: "set null" }),
  medplumEpisodeOfCareId: text("medplum_episode_of_care_id"),
  type: text("type").notNull(), // chronic, acute, preventive, etc.
  diagnosis: jsonb("diagnosis"), // Array of Condition references
  periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
  periodEnd: timestamp("period_end", { withTimezone: true }),
  status: text("status").notNull().default("planned"), // planned, active, onhold, finished, cancelled
  priority: integer("priority").default(1),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const carePlans = pgTable("care_plans", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  episodeOfCareId: uuid("episode_of_care_id")
    .notNull()
    .references(() => episodesOfCare.id, { onDelete: "cascade" }),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patientProfiles.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  practitionerId: uuid("practitioner_id").references(() => staff.id, { onDelete: "set null" }),
  medplumCarePlanId: text("medplum_care_plan_id"),
  title: text("title").notNull(),
  description: text("description"),
  category: jsonb("category"), // Array of CodeableConcept
  status: text("status").notNull().default("draft"), // draft, active, on-hold, revoked, completed, entered-in-error
  intent: text("intent").notNull().default("plan"), // proposal, plan, order, option
  periodStart: timestamp("period_start", { withTimezone: true }),
  periodEnd: timestamp("period_end", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const goals = pgTable("goals", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  carePlanId: uuid("care_plan_id")
    .notNull()
    .references(() => carePlans.id, { onDelete: "cascade" }),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patientProfiles.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  practitionerId: uuid("practitioner_id").references(() => staff.id, { onDelete: "set null" }),
  medplumGoalId: text("medplum_goal_id"),
  description: text("description").notNull(),
  target: jsonb("target"), // Array of Goal.Target
  status: text("status").notNull().default("proposed"), // proposed, planned, accepted, active, on-hold, completed, cancelled, entered-in-error, rejected
  priority: integer("priority").default(1),
  startDate: timestamp("start_date", { withTimezone: true }),
  dueDate: timestamp("due_date", { withTimezone: true }),
  outcome: jsonb("outcome"), // Array of Goal.Outcome
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type EpisodeOfCare = typeof episodesOfCare.$inferSelect;
export type NewEpisodeOfCare = typeof episodesOfCare.$inferInsert;
export type CarePlan = typeof carePlans.$inferSelect;
export type NewCarePlan = typeof carePlans.$inferInsert;
export type Goal = typeof goals.$inferSelect;
export type NewGoal = typeof goals.$inferInsert;