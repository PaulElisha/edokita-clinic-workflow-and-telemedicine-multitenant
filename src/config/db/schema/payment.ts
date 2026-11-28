/** @format */
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  pgEnum,
} from "drizzle-orm/pg-core";
import { users } from "./user.ts";
import { staff } from "./staff.ts";

export const CURRENCIES = ["NGN", "CAD", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const SUBSCRIPTION_PLAN_STATUSES = ["active", "archived"] as const;
export type SubscriptionPlanStatus = (typeof SUBSCRIPTION_PLAN_STATUSES)[number];

export const PATIENT_SUBSCRIPTION_STATUSES = [
  "active",
  "expired",
  "cancelled",
] as const;
export type PatientSubscriptionStatus = (typeof PATIENT_SUBSCRIPTION_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "pending",
  "paid",
  "failed",
  "refunded",
  "covered_by_plan",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REFUND_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "processed",
  "failed",
] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const REFUND_DESTINATIONS = ["bank", "wallet"] as const;
export type RefundDestination = (typeof REFUND_DESTINATIONS)[number];

export const WALLET_TRANSACTION_TYPES = ["credit", "debit"] as const;
export type WalletTransactionType = (typeof WALLET_TRANSACTION_TYPES)[number];

// Subscription Plans (admin-created packages like "5 consultations for ₦50,000")
export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: text("name").notNull(),
    description: text("description"),
    consultationCount: integer("consultation_count").notNull(),
    priceNgn: integer("price_ngn").notNull(),
    priceCad: integer("price_cad").notNull(),
    priceUsd: integer("price_usd").notNull(),
    validityDays: integer("validity_days").notNull(),
    status: text("status")
      .$type<SubscriptionPlanStatus>()
      .notNull()
      .default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("subscription_plans_status_idx").on(t.status)],
);

// Patient Subscriptions (purchased plans)
export const patientSubscriptions = pgTable(
  "patient_subscriptions",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "restrict" }),
    consultationsTotal: integer("consultations_total").notNull(),
    consultationsRemaining: integer("consultations_remaining").notNull(),
    status: text("status")
      .$type<PatientSubscriptionStatus>()
      .notNull()
      .default("active"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("patient_subscriptions_patient_idx").on(t.patientId),
    index("patient_subscriptions_status_idx").on(t.status),
  ],
);

// Wallets (platform credits)
export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    balanceMinor: integer("balance_minor").notNull().default(0),
    currency: text("currency").$type<Currency>().notNull().default("NGN"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("wallets_user_idx").on(t.userId)],
);

// Wallet Transactions (audit trail)
export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => wallets.id, { onDelete: "cascade" }),
    type: text("type").$type<WalletTransactionType>().notNull(),
    amountMinor: integer("amount_minor").notNull(),
    balanceAfterMinor: integer("balance_after_minor").notNull(),
    reference: text("reference"),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("wallet_transactions_wallet_idx").on(t.walletId)],
);

// Payments (for appointments, subscriptions, pharmacy, lab)
export const payments = pgTable(
  "payments",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").$type<Currency>().notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("pending"),
    provider: text("provider"), // 'stripe' | 'wallet' | 'cash' | 'card'
    providerReference: text("provider_reference"),
    reference: text("reference"),
    metadata: text("metadata"), // JSON string for flexible data
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("payments_user_idx").on(t.userId),
    index("payments_status_idx").on(t.status),
    index("payments_provider_ref_idx").on(t.providerReference),
  ],
);

// Refunds
export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").$type<Currency>().notNull(),
    destination: text("destination").$type<RefundDestination>().notNull(),
    status: text("status").$type<RefundStatus>().notNull().default("pending"),
    reason: text("reason"),
    providerRefundId: text("provider_refund_id"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("refunds_payment_idx").on(t.paymentId),
    index("refunds_status_idx").on(t.status),
  ],
);

// Appointment Payments (link appointments to payments/subscriptions)
export const appointmentPayments = pgTable(
  "appointment_payments",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    appointmentId: text("appointment_id").notNull(), // Medplum Appointment ID
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    doctorId: uuid("doctor_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    paymentId: uuid("payment_id").references(() => payments.id, {
      onDelete: "set null",
    }),
    subscriptionId: uuid("subscription_id").references(
      () => patientSubscriptions.id,
      { onDelete: "set null" },
    ),
    amountMinor: integer("amount_minor"),
    currency: text("currency").$type<Currency>(),
    paymentStatus: text("payment_status")
      .$type<PaymentStatus>()
      .notNull()
      .default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("appointment_payments_appointment_idx").on(t.appointmentId),
    index("appointment_payments_patient_idx").on(t.patientId),
    index("appointment_payments_doctor_idx").on(t.doctorId),
  ],
);

export type SubscriptionPlan = typeof subscriptionPlans.$inferSelect;
export type NewSubscriptionPlan = typeof subscriptionPlans.$inferInsert;

export type PatientSubscription = typeof patientSubscriptions.$inferSelect;
export type NewPatientSubscription = typeof patientSubscriptions.$inferInsert;

export type Wallet = typeof wallets.$inferSelect;
export type NewWallet = typeof wallets.$inferInsert;

export type WalletTransaction = typeof walletTransactions.$inferSelect;
export type NewWalletTransaction = typeof walletTransactions.$inferInsert;

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;

export type Refund = typeof refunds.$inferSelect;
export type NewRefund = typeof refunds.$inferInsert;

export type AppointmentPayment = typeof appointmentPayments.$inferSelect;
export type NewAppointmentPayment = typeof appointmentPayments.$inferInsert;