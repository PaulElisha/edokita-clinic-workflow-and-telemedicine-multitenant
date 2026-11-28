/** @format */
import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uuid, boolean, integer } from "drizzle-orm/pg-core";

export const clinics = pgTable("clinics", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  externalId: text("external_id").notNull().unique(),
  medplumOrganizationId: text("medplum_organization_id"),
  address: text("address"),
  city: text("city"),
  state: text("state"),
  country: text("country").notNull().default("NG"),
  currency: text("currency").notNull().default("NGN"),
  operatingHoursStart: text("operating_hours_start").default("09:00"),
  operatingHoursEnd: text("operating_hours_end").default("17:00"),
  phone: text("phone"),
  email: text("email"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const departments = pgTable("departments", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  medplumHealthcareServiceId: text("medplum_healthcare_service_id"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const clinicShifts = pgTable("clinic_shifts", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  staffId: uuid("staff_id").notNull(),
  dayOfWeek: integer("day_of_week").notNull(), // 0=Sunday, 1=Monday, etc.
  startTime: text("start_time").notNull(), // HH:MM format
  endTime: text("end_time").notNull(), // HH:MM format
  slotDuration: integer("slot_duration").notNull().default(30), // minutes
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const tokenQueue = pgTable("token_queue", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  patientId: text("patient_id").notNull(),
  appointmentId: text("appointment_id"),
  tokenNumber: integer("token_number").notNull(),
  status: text("status").notNull().default("waiting"), // waiting, called, served, skipped
  issuedAt: timestamp("issued_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  calledAt: timestamp("called_at", { withTimezone: true }),
  servedAt: timestamp("served_at", { withTimezone: true }),
});

export type Clinic = typeof clinics.$inferSelect;
export type NewClinic = typeof clinics.$inferInsert;
export type Department = typeof departments.$inferSelect;
export type NewDepartment = typeof departments.$inferInsert;
export type ClinicShift = typeof clinicShifts.$inferSelect;
export type NewClinicShift = typeof clinicShifts.$inferInsert;
export type TokenQueue = typeof tokenQueue.$inferSelect;
export type NewTokenQueue = typeof tokenQueue.$inferInsert;