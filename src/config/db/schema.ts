/** @format */

import { users } from "./schema/user.ts";
import { staff } from "./schema/staff.ts";
import { patientProfiles } from "./schema/patient.ts";
import {
  appointmentBookings,
  appointmentOverrides,
  appointmentWaitlist,
  providerSchedules,
} from "./schema/appointment.ts";
import { passwordResetTokens, refreshTokens } from "./schema/auth.ts";
import {
  conversationMessages,
  conversationThreads,
  notifications,
  threadReads,
} from "./schema/messaging.ts";
import { emrAccessRequests, emrRecordAuthors } from "./schema/emr.ts";
import { clinics } from "./schema/clinic.ts";
import {
  episodesOfCare,
  carePlans,
  goals,
} from "./schema/careplan.ts";
import {
  labTests,
  labPackages,
  labOrders,
  labOrderItems,
  labResults,
  labTimeSlots,
} from "./schema/lab-marketplace.ts";
import {
  banners,
  healthTips,
  blogs,
  contentCategories,
} from "./schema/content.ts";
import {
  supportTickets,
  supportMessages,
  supportCategories,
  tawkConfig,
} from "./schema/support.ts";
import {
  auditLogs,
  reports,
  reportExecutions,
  dashboardWidgets,
} from "./schema/analytics.ts";
import { prescriptions } from "./schema/prescription.ts";
import {
  subscriptionPlans,
  patientSubscriptions,
  wallets,
  walletTransactions,
  payments,
  refunds,
  appointmentPayments,
} from "./schema/payment.ts";

export default {
  users,
  staff,
  patientProfiles,
  appointmentBookings,
  appointmentOverrides,
  providerSchedules,
  appointmentWaitlist,
  refreshTokens,
  passwordResetTokens,
  conversationThreads,
  conversationMessages,
  threadReads,
  notifications,
  emrAccessRequests,
  emrRecordAuthors,
  clinics,
  episodesOfCare,
  carePlans,
  goals,
  labTests,
  labPackages,
  labOrders,
  labOrderItems,
  labResults,
  labTimeSlots,
  banners,
  healthTips,
  blogs,
  contentCategories,
  supportTickets,
  supportMessages,
  supportCategories,
  tawkConfig,
  auditLogs,
  reports,
  reportExecutions,
  dashboardWidgets,
  prescriptions,
  subscriptionPlans,
  patientSubscriptions,
  wallets,
  walletTransactions,
  payments,
  refunds,
  appointmentPayments,
};