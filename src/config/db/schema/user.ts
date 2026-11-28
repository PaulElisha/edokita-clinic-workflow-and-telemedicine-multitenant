/** @format */
import { sql } from "drizzle-orm";
import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const ACCOUNT_TYPES = ["patient", "staff"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const users = pgTable("app_users", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  accountType: text("account_type").$type<AccountType>().notNull(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  medplumPatientId: text("medplum_patient_id"),
  medplumMembershipId: text("medplum_membership_id"),
  sessionEpoch: integer("session_epoch").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;