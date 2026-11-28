/** @format */
import { z } from "zod";

export const ACCOUNT_TYPES = ["patient", "staff"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const accountTypeSchema = z.enum(ACCOUNT_TYPES);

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

export const staffRoleSchema = z.enum(STAFF_ROLES);

export const STAFF_STATUSES = ["pending", "active", "inactive"] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];