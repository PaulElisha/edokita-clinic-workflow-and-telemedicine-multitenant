/** @format */

import { sql } from "drizzle-orm";
import { pgTable, uuid, text, timestamp, jsonb, integer } from "drizzle-orm/pg-core";
import { patientProfiles } from "./patient.ts";
import { staff } from "./staff.ts";
import { clinics } from "./clinic.ts";

export const prescriptions = pgTable("prescriptions", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patientProfiles.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  practitionerId: uuid("practitioner_id").references(() => staff.id, { onDelete: "set null" }),
  medplumMedicationRequestId: text("medplum_medication_request_id"),
  medicationName: text("medication_name").notNull(),
  rxnormCode: text("rxnorm_code"),
  dosageInstruction: text("dosage_instruction"),
  status: text("status").notNull().default("active"),
  dispenseCount: integer("dispense_count").default(0),
  refillsAllowed: integer("refills_allowed").default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Prescription = typeof prescriptions.$inferSelect;
export type NewPrescription = typeof prescriptions.$inferInsert;