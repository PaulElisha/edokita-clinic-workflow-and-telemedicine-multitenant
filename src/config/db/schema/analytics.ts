/** @format */

import { sql } from "drizzle-orm";
import { pgTable, uuid, text, timestamp, integer, jsonb, boolean } from "drizzle-orm/pg-core";
import { users } from "./user.ts";
import { clinics } from "./clinic.ts";

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  clinicId: uuid("clinic_id").references(() => clinics.id, { onDelete: "set null" }),
  action: text("action").notNull(), // create, read, update, delete, login, logout, export, etc.
  resourceType: text("resource_type").notNull(), // patient, appointment, prescription, lab_order, etc.
  resourceId: text("resource_id"),
  oldValues: jsonb("old_values"),
  newValues: jsonb("new_values"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const reports = pgTable("reports", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  type: text("type").notNull(), // revenue, appointments, patients, prescriptions, lab_orders, etc.
  clinicId: uuid("clinic_id").references(() => clinics.id, { onDelete: "cascade" }),
  filters: jsonb("filters"), // JSON filters for the report
  schedule: jsonb("schedule"), // { frequency: 'daily'|'weekly'|'monthly', time: 'HH:MM', recipients: [] }
  lastGeneratedAt: timestamp("last_generated_at", { withTimezone: true }),
  isActive: boolean("is_active").default(true),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const reportExecutions = pgTable("report_executions", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  reportId: uuid("report_id")
    .notNull()
    .references(() => reports.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"), // pending, completed, failed
  resultUrl: text("result_url"),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const dashboardWidgets = pgTable("dashboard_widgets", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id").references(() => clinics.id, { onDelete: "cascade" }),
  widgetType: text("widget_type").notNull(), // metric, chart, table, list
  title: text("title").notNull(),
  config: jsonb("config").notNull(), // Widget-specific configuration
  position: integer("position").default(0),
  size: text("size").default("medium"), // small, medium, large, full
  isVisible: boolean("is_visible").default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
export type Report = typeof reports.$inferSelect;
export type NewReport = typeof reports.$inferInsert;
export type ReportExecution = typeof reportExecutions.$inferSelect;
export type NewReportExecution = typeof reportExecutions.$inferInsert;
export type DashboardWidget = typeof dashboardWidgets.$inferSelect;
export type NewDashboardWidget = typeof dashboardWidgets.$inferInsert;