/** @format */

import { sql } from "drizzle-orm";
import { pgTable, uuid, text, timestamp, integer, boolean, jsonb, numeric } from "drizzle-orm/pg-core";
import { patientProfiles } from "./patient.ts";
import { clinics } from "./clinic.ts";
import { staff } from "./staff.ts";

export const labTests = pgTable("lab_tests", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category"), // hematology, chemistry, microbiology, etc.
  loincCode: text("loinc_code"),
  priceNgn: integer("price_ngn"),
  priceCad: integer("price_cad"),
  priceUsd: integer("price_usd"),
  currency: text("currency").notNull().default("NGN"),
  sampleType: text("sample_type"), // blood, urine, stool, swab, etc.
  preparationInstructions: text("preparation_instructions"),
  turnaroundHours: integer("turnaround_hours").default(24),
  homeCollectionAvailable: boolean("home_collection_available").default(false),
  homeCollectionFeeNgn: integer("home_collection_fee_ngn"),
  homeCollectionFeeCad: integer("home_collection_fee_cad"),
  homeCollectionFeeUsd: integer("home_collection_fee_usd"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const labPackages = pgTable("lab_packages", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  testIds: uuid("test_ids").array().notNull(),
  priceNgn: integer("price_ngn"),
  priceCad: integer("price_cad"),
  priceUsd: integer("price_usd"),
  currency: text("currency").notNull().default("NGN"),
  discountPercent: integer("discount_percent").default(0),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const labOrders = pgTable("lab_orders", {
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
  orderNumber: text("order_number").notNull().unique(),
  collectionType: text("collection_type").notNull().default("lab_visit"), // lab_visit, home_collection
  status: text("status").notNull().default("pending"), // pending, confirmed, collected, processing, completed, cancelled
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  collectedAt: timestamp("collected_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  address: jsonb("address"), // For home collection
  collectorId: uuid("collector_id").references(() => staff.id, { onDelete: "set null" }),
  totalAmountMinor: integer("total_amount_minor").notNull(),
  currency: text("currency").notNull().default("NGN"),
  paymentStatus: text("payment_status").notNull().default("pending"), // pending, paid, refunded
  paymentId: uuid("payment_id"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const labOrderItems = pgTable("lab_order_items", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  orderId: uuid("order_id")
    .notNull()
    .references(() => labOrders.id, { onDelete: "cascade" }),
  testId: uuid("test_id")
    .notNull()
    .references(() => labTests.id, { onDelete: "restrict" }),
  quantity: integer("quantity").default(1),
  unitPriceMinor: integer("unit_price_minor").notNull(),
  status: text("status").notNull().default("pending"), // pending, collected, processing, completed
  resultId: uuid("result_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const labResults = pgTable("lab_results", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  orderId: uuid("order_id")
    .notNull()
    .references(() => labOrders.id, { onDelete: "cascade" }),
  orderItemId: uuid("order_item_id")
    .notNull()
    .references(() => labOrderItems.id, { onDelete: "cascade" }),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patientProfiles.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  practitionerId: uuid("practitioner_id").references(() => staff.id, { onDelete: "set null" }),
  medplumDiagnosticReportId: text("medplum_diagnostic_report_id"),
  pdfUrl: text("pdf_url"),
  pdfStorageKey: text("pdf_storage_key"),
  observations: jsonb("observations"), // Array of observation results with value, unit, referenceRange, flag
  status: text("status").notNull().default("draft"), // draft, verified, final, amended
  verifiedBy: uuid("verified_by").references(() => staff.id, { onDelete: "set null" }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const labTimeSlots = pgTable("lab_time_slots", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" }),
  dayOfWeek: integer("day_of_week").notNull(), // 0=Sunday
  startTime: text("start_time").notNull(), // HH:MM
  endTime: text("end_time").notNull(), // HH:MM
  slotDurationMinutes: integer("slot_duration_minutes").notNull().default(30),
  maxAppointmentsPerSlot: integer("max_appointments_per_slot").default(1),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type LabTest = typeof labTests.$inferSelect;
export type NewLabTest = typeof labTests.$inferInsert;
export type LabPackage = typeof labPackages.$inferSelect;
export type NewLabPackage = typeof labPackages.$inferInsert;
export type LabOrder = typeof labOrders.$inferSelect;
export type NewLabOrder = typeof labOrders.$inferInsert;
export type LabOrderItem = typeof labOrderItems.$inferSelect;
export type NewLabOrderItem = typeof labOrderItems.$inferInsert;
export type LabResult = typeof labResults.$inferSelect;
export type NewLabResult = typeof labResults.$inferInsert;
export type LabTimeSlot = typeof labTimeSlots.$inferSelect;
export type NewLabTimeSlot = typeof labTimeSlots.$inferInsert;