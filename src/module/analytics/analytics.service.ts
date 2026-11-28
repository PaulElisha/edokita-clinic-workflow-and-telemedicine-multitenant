/** @format */

import { Transactional } from "@db/transaction.ts";
import { db } from "@db/db.ts";
import {
  auditLogs,
  reports,
  reportExecutions,
  dashboardWidgets,
} from "@db/schema/analytics.ts";
import {
  appointmentBookings,
  appointmentOverrides,
  appointmentWaitlist,
  providerSchedules,
} from "@db/schema/appointment.ts";
import { patientProfiles } from "@db/schema/patient.ts";
import { staff } from "@db/schema/staff.ts";
import { clinics } from "@db/schema/clinic.ts";
import { subscriptionPlans, patientSubscriptions, wallets, payments, refunds, appointmentPayments } from "@db/schema/payment.ts";
import { labOrders, labResults } from "@db/schema/lab-marketplace.ts";
import { prescriptions } from "@db/schema/prescription.ts";
import { episodesOfCare, carePlans, goals } from "@db/schema/careplan.ts";
import { eq, and, desc, sql, count, gte, lte, sum, avg } from "drizzle-orm";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import type {
  AuditLog,
  NewAuditLog,
  Report,
  NewReport,
  ReportExecution,
  DashboardWidget,
  NewDashboardWidget,
} from "@db/schema/analytics.ts";

function toAuditLog(row: AuditLog) {
  return {
    id: row.id,
    userId: row.userId,
    clinicId: row.clinicId,
    action: row.action,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    oldValues: row.oldValues,
    newValues: row.newValues,
    ipAddress: row.ipAddress,
    userAgent: row.userAgent,
    metadata: row.metadata,
    createdAt: row.createdAt.toISOString(),
  };
}

function toReport(row: Report) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    type: row.type,
    clinicId: row.clinicId,
    filters: row.filters,
    schedule: row.schedule,
    lastGeneratedAt: row.lastGeneratedAt?.toISOString() ?? null,
    isActive: row.isActive,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toReportExecution(row: ReportExecution) {
  return {
    id: row.id,
    reportId: row.reportId,
    status: row.status,
    resultUrl: row.resultUrl,
    error: row.error,
    startedAt: row.startedAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

function toWidget(row: DashboardWidget) {
  return {
    id: row.id,
    userId: row.userId,
    clinicId: row.clinicId,
    widgetType: row.widgetType,
    title: row.title,
    config: row.config,
    position: row.position,
    size: row.size,
    isVisible: row.isVisible,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class AnalyticsService {
  // Audit Logs
  @Transactional()
  static async createAuditLog(
    data: Omit<NewAuditLog, "id" | "createdAt">,
  ): Promise<Result<ReturnType<typeof toAuditLog>>> {
    try {
      const [row] = await db.insert(auditLogs).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create audit log")];
      return [toAuditLog(row), null];
    } catch (e) {
      return [null, asError(e, "createAuditLog")];
    }
  }

  static async listAuditLogs(
    filters: {
      userId?: string;
      clinicId?: string;
      action?: string;
      resourceType?: string;
      resourceId?: string;
      startDate?: Date;
      endDate?: Date;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<Result<{ total: number; items: ReturnType<typeof toAuditLog>[] }>> {
    try {
      const conditions = [];
      if (filters.userId) conditions.push(eq(auditLogs.userId, filters.userId));
      if (filters.clinicId) conditions.push(eq(auditLogs.clinicId, filters.clinicId));
      if (filters.action) conditions.push(eq(auditLogs.action, filters.action));
      if (filters.resourceType) conditions.push(eq(auditLogs.resourceType, filters.resourceType));
      if (filters.resourceId) conditions.push(eq(auditLogs.resourceId, filters.resourceId));
      if (filters.startDate) conditions.push(gte(auditLogs.createdAt, filters.startDate));
      if (filters.endDate) conditions.push(lte(auditLogs.createdAt, filters.endDate));

      const [items, countResult] = await Promise.all([
        db
          .select()
          .from(auditLogs)
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .orderBy(desc(auditLogs.createdAt))
          .limit(filters.limit ?? 100)
          .offset(filters.offset ?? 0),
        db
          .select({ count: count() })
          .from(auditLogs)
          .where(conditions.length > 0 ? and(...conditions) : undefined),
      ]);

      return [{ total: countResult[0]?.count ?? 0, items: items.map(toAuditLog) }, null];
    } catch (e) {
      return [null, asError(e, "listAuditLogs")];
    }
  }

  // Dashboard Metrics
  static async getPlatformMetrics(): Promise<Result<{
    totalClinics: number;
    totalUsers: number;
    totalPatients: number;
    totalStaff: number;
    totalAppointments: number;
    totalRevenue: number;
    activeSubscriptions: number;
  }>> {
    try {
      const [
        clinicsCount,
        usersCount,
        patientsCount,
        staffCount,
        appointmentsCount,
        revenueSum,
        subscriptionsCount,
      ] = await Promise.all([
        db.select({ count: count() }).from(clinics),
        db.select({ count: count() }).from(patientProfiles),
        db.select({ count: count() }).from(patientProfiles),
        db.select({ count: count() }).from(staff),
        db.select({ count: count() }).from(appointmentBookings),
        db.select({ total: sum(payments.amountMinor) }).from(payments).where(eq(payments.status, "paid")),
        db.select({ count: count() }).from(patientSubscriptions).where(eq(patientSubscriptions.status, "active")),
      ]);

      return [{
        totalClinics: clinicsCount[0]?.count ?? 0,
        totalUsers: usersCount[0]?.count ?? 0,
        totalPatients: patientsCount[0]?.count ?? 0,
        totalStaff: staffCount[0]?.count ?? 0,
        totalAppointments: appointmentsCount[0]?.count ?? 0,
        totalRevenue: Number(revenueSum[0]?.total ?? 0),
        activeSubscriptions: subscriptionsCount[0]?.count ?? 0,
      }, null];
    } catch (e) {
      return [null, asError(e, "getPlatformMetrics")];
    }
  }

  static async getClinicMetrics(clinicId: string): Promise<Result<{
    totalPatients: number;
    totalStaff: number;
    totalAppointments: number;
    upcomingAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    totalRevenue: number;
    revenueThisMonth: number;
    activeSubscriptions: number;
    walletBalances: number;
    labOrdersCount: number;
    prescriptionsCount: number;
  }>> {
    try {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      // Get patients who have appointments at this clinic
      const patientsCount = await db
        .select({ count: count() })
        .from(patientProfiles)
        .where(sql`EXISTS (
          SELECT 1 FROM ${appointmentBookings} 
          WHERE ${appointmentBookings}.patientId = ${patientProfiles}.id 
          AND ${appointmentBookings}.clinicId = ${clinicId}
        )`);

      // Get active staff at this clinic
      const staffCount = await db
        .select({ count: count() })
        .from(staff)
        .where(and(eq(staff.clinicId, clinicId), eq(staff.status, "active")));

      // Appointments at this clinic
      const appointmentsCount = await db
        .select({ count: count() })
        .from(appointmentBookings)
        .where(eq(appointmentBookings.clinicId, clinicId));

      const upcomingCount = await db
        .select({ count: count() })
        .from(appointmentBookings)
        .where(and(eq(appointmentBookings.clinicId, clinicId), gte(appointmentBookings.start, now)));

      const completedCount = await db
        .select({ count: count() })
        .from(appointmentBookings)
        .where(and(eq(appointmentBookings.clinicId, clinicId), eq(appointmentBookings.status, "completed")));

      const cancelledCount = await db
        .select({ count: count() })
        .from(appointmentBookings)
        .where(and(eq(appointmentBookings.clinicId, clinicId), eq(appointmentBookings.status, "cancelled")));

      // Revenue from payments linked to appointments at this clinic
      const revenueSum = await db
        .select({ total: sum(payments.amountMinor) })
        .from(payments)
        .innerJoin(appointmentPayments, eq(appointmentPayments.paymentId, payments.id))
        .innerJoin(appointmentBookings, eq(appointmentBookings.id, appointmentPayments.appointmentId))
        .where(and(eq(appointmentBookings.clinicId, clinicId), eq(payments.status, "paid")));

      const revenueMonthSum = await db
        .select({ total: sum(payments.amountMinor) })
        .from(payments)
        .innerJoin(appointmentPayments, eq(appointmentPayments.paymentId, payments.id))
        .innerJoin(appointmentBookings, eq(appointmentBookings.id, appointmentPayments.appointmentId))
        .where(and(
          eq(appointmentBookings.clinicId, clinicId),
          eq(payments.status, "paid"),
          gte(payments.createdAt, startOfMonth)
        ));

      // Subscriptions for patients who have appointments at this clinic
      const subscriptionsCount = await db
        .select({ count: count() })
        .from(patientSubscriptions)
        .innerJoin(patientProfiles, eq(patientProfiles.userId, patientSubscriptions.patientId))
        .where(and(
          eq(patientSubscriptions.status, "active"),
          sql`EXISTS (
            SELECT 1 FROM ${appointmentBookings} 
            WHERE ${appointmentBookings}.patientId = ${patientProfiles}.id 
            AND ${appointmentBookings}.clinicId = ${clinicId}
          )`
        ));

      // Wallet balances for patients who have appointments at this clinic
      const walletSum = await db
        .select({ total: sum(wallets.balanceMinor) })
        .from(wallets)
        .innerJoin(patientProfiles, eq(patientProfiles.userId, wallets.userId))
        .where(sql`EXISTS (
          SELECT 1 FROM ${appointmentBookings} 
          WHERE ${appointmentBookings}.patientId = ${patientProfiles}.id 
          AND ${appointmentBookings}.clinicId = ${clinicId}
        )`);

      // Lab orders at this clinic
      const labOrdersCount = await db
        .select({ count: count() })
        .from(labOrders)
        .where(eq(labOrders.clinicId, clinicId));

      // Prescriptions at this clinic
      const prescriptionsCount = await db
        .select({ count: count() })
        .from(prescriptions)
        .where(eq(prescriptions.clinicId, clinicId));

      return [{
        totalPatients: Number(patientsCount[0]?.count ?? 0),
        totalStaff: Number(staffCount[0]?.count ?? 0),
        totalAppointments: Number(appointmentsCount[0]?.count ?? 0),
        upcomingAppointments: Number(upcomingCount[0]?.count ?? 0),
        completedAppointments: Number(completedCount[0]?.count ?? 0),
        cancelledAppointments: Number(cancelledCount[0]?.count ?? 0),
        totalRevenue: Number(revenueSum[0]?.total ?? 0),
        revenueThisMonth: Number(revenueMonthSum[0]?.total ?? 0),
        activeSubscriptions: Number(subscriptionsCount[0]?.count ?? 0),
        walletBalances: Number(walletSum[0]?.total ?? 0),
        labOrdersCount: Number(labOrdersCount[0]?.count ?? 0),
        prescriptionsCount: Number(prescriptionsCount[0]?.count ?? 0),
      }, null];
    } catch (e) {
      return [null, asError(e, "getClinicMetrics")];
    }
  }

  static async getRevenueAnalytics(
    clinicId: string,
    startDate: Date,
    endDate: Date,
    groupBy: "day" | "week" | "month" = "day",
  ): Promise<Result<{ date: string; revenue: number; appointments: number }[]>> {
    try {
      const dateFormat = groupBy === "day" ? "YYYY-MM-DD" : groupBy === "week" ? "YYYY-WW" : "YYYY-MM";
      
      const result = await db
        .select({
          date: sql<string>`to_char(${payments.createdAt}, ${dateFormat})`,
          revenue: sum(payments.amountMinor),
          appointments: count(),
        })
        .from(payments)
        .innerJoin(appointmentPayments, eq(appointmentPayments.paymentId, payments.id))
        .innerJoin(appointmentBookings, eq(appointmentBookings.id, appointmentPayments.appointmentId))
        .where(
          and(
            eq(appointmentBookings.clinicId, clinicId),
            eq(payments.status, "paid"),
            gte(payments.createdAt, startDate),
            lte(payments.createdAt, endDate),
          ),
        )
        .groupBy(sql`to_char(${payments.createdAt}, ${dateFormat})`)
        .orderBy(sql`to_char(${payments.createdAt}, ${dateFormat})`);

      return [result.map((r) => ({
        date: r.date,
        revenue: Number(r.revenue ?? 0),
        appointments: Number(r.appointments ?? 0),
      })), null];
    } catch (e) {
      return [null, asError(e, "getRevenueAnalytics")];
    }
  }

  static async getAppointmentAnalytics(
    clinicId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Result<{
    byStatus: { status: string; count: number }[];
    byType: { type: string; count: number }[];
    byDoctor: { doctorId: string; doctorName: string; count: number }[];
    avgWaitTime: number;
    noShowRate: number;
  }>> {
    try {
      const [byStatus, byType, byDoctor, noShowData] = await Promise.all([
        db
          .select({ status: appointmentBookings.status, count: count() })
          .from(appointmentBookings)
          .where(and(eq(appointmentBookings.clinicId, clinicId), gte(appointmentBookings.createdAt, startDate), lte(appointmentBookings.createdAt, endDate)))
          .groupBy(appointmentBookings.status),
        db
          .select({ type: appointmentBookings.serviceTypeReference, count: count() })
          .from(appointmentBookings)
          .where(and(eq(appointmentBookings.clinicId, clinicId), gte(appointmentBookings.createdAt, startDate), lte(appointmentBookings.createdAt, endDate)))
          .groupBy(appointmentBookings.serviceTypeReference),
        db
          .select({ doctorId: appointmentBookings.practitionerId, count: count() })
          .from(appointmentBookings)
          .where(and(eq(appointmentBookings.clinicId, clinicId), gte(appointmentBookings.createdAt, startDate), lte(appointmentBookings.createdAt, endDate)))
          .groupBy(appointmentBookings.practitionerId),
        db
          .select({
            total: count(),
            noShows: sql<number>`count(*) filter (where ${appointmentBookings.status} = 'no_show')`,
          })
          .from(appointmentBookings)
          .where(and(eq(appointmentBookings.clinicId, clinicId), gte(appointmentBookings.createdAt, startDate), lte(appointmentBookings.createdAt, endDate))),
      ]);

      const total = Number(noShowData[0]?.total ?? 0);
      const noShows = Number(noShowData[0]?.noShows ?? 0);

      return [{
        byStatus: byStatus.map((r) => ({ status: r.status ?? "unknown", count: Number(r.count) })),
        byType: byType.map((r) => ({ type: r.type ?? "unknown", count: Number(r.count) })),
        byDoctor: byDoctor.map((r) => ({ doctorId: r.doctorId ?? "", doctorName: "", count: Number(r.count) })),
        avgWaitTime: 0, // Would need additional tracking
        noShowRate: total > 0 ? (noShows / total) * 100 : 0,
      }, null];
    } catch (e) {
      return [null, asError(e, "getAppointmentAnalytics")];
    }
  }

  // Reports
  @Transactional()
  static async createReport(
    data: Omit<NewReport, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toReport>>> {
    try {
      const [row] = await db.insert(reports).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create report")];
      return [toReport(row), null];
    } catch (e) {
      return [null, asError(e, "createReport")];
    }
  }

  static async getReport(id: string): Promise<Result<ReturnType<typeof toReport> | null>> {
    try {
      const [row] = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
      return [row ? toReport(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getReport")];
    }
  }

  static async listReports(
    clinicId?: string,
    activeOnly = true,
  ): Promise<Result<ReturnType<typeof toReport>[]>> {
    try {
      const conditions = [];
      if (clinicId) conditions.push(eq(reports.clinicId, clinicId));
      if (activeOnly) conditions.push(eq(reports.isActive, true));

      const rows = await db
        .select()
        .from(reports)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(reports.createdAt));
      return [rows.map(toReport), null];
    } catch (e) {
      return [null, asError(e, "listReports")];
    }
  }

  @Transactional()
  static async updateReport(
    id: string,
    data: Partial<NewReport>,
  ): Promise<Result<ReturnType<typeof toReport>>> {
    try {
      const [row] = await db
        .update(reports)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(reports.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Report not found")];
      return [toReport(row), null];
    } catch (e) {
      return [null, asError(e, "updateReport")];
    }
  }

  @Transactional()
  static async deleteReport(id: string): Promise<Result<void>> {
    try {
      await db.delete(reports).where(eq(reports.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteReport")];
    }
  }

  static async executeReport(
    reportId: string,
  ): Promise<Result<ReturnType<typeof toReportExecution>>> {
    try {
      const [report] = await db.select().from(reports).where(eq(reports.id, reportId)).limit(1);
      if (!report) return [null, APIError.notFound("Report not found")];

      const [execution] = await db
        .insert(reportExecutions)
        .values({ reportId, status: "pending" })
        .returning();

      // In a real implementation, this would be async with a job queue
      // For now, we'll just mark it as completed
      await db
        .update(reportExecutions)
        .set({ status: "completed", completedAt: new Date(), resultUrl: `/api/reports/${reportId}/result` })
        .where(eq(reportExecutions.id, execution.id));

      await db
        .update(reports)
        .set({ lastGeneratedAt: new Date() })
        .where(eq(reports.id, reportId));

      return [toReportExecution({ ...execution, status: "completed", completedAt: new Date(), resultUrl: `/api/reports/${reportId}/result` }), null];
    } catch (e) {
      return [null, asError(e, "executeReport")];
    }
  }

  static async getReportExecutions(
    reportId: string,
  ): Promise<Result<ReturnType<typeof toReportExecution>[]>> {
    try {
      const rows = await db
        .select()
        .from(reportExecutions)
        .where(eq(reportExecutions.reportId, reportId))
        .orderBy(desc(reportExecutions.startedAt));
      return [rows.map(toReportExecution), null];
    } catch (e) {
      return [null, asError(e, "getReportExecutions")];
    }
  }

  // Dashboard Widgets
  @Transactional()
  static async createWidget(
    data: Omit<NewDashboardWidget, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toWidget>>> {
    try {
      const [row] = await db.insert(dashboardWidgets).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create widget")];
      return [toWidget(row), null];
    } catch (e) {
      return [null, asError(e, "createWidget")];
    }
  }

  static async getUserWidgets(
    userId: string,
    clinicId?: string,
  ): Promise<Result<ReturnType<typeof toWidget>[]>> {
    try {
      const conditions = [eq(dashboardWidgets.userId, userId)];
      if (clinicId) conditions.push(eq(dashboardWidgets.clinicId, clinicId));

      const rows = await db
        .select()
        .from(dashboardWidgets)
        .where(and(...conditions))
        .orderBy(dashboardWidgets.position);
      return [rows.map(toWidget), null];
    } catch (e) {
      return [null, asError(e, "getUserWidgets")];
    }
  }

  @Transactional()
  static async updateWidget(
    id: string,
    data: Partial<NewDashboardWidget>,
  ): Promise<Result<ReturnType<typeof toWidget>>> {
    try {
      const [row] = await db
        .update(dashboardWidgets)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(dashboardWidgets.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Widget not found")];
      return [toWidget(row), null];
    } catch (e) {
      return [null, asError(e, "updateWidget")];
    }
  }

  @Transactional()
  static async deleteWidget(id: string): Promise<Result<void>> {
    try {
      await db.delete(dashboardWidgets).where(eq(dashboardWidgets.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteWidget")];
    }
  }

  @Transactional()
  static async reorderWidgets(
    userId: string,
    widgetIds: string[],
  ): Promise<Result<void>> {
    try {
      for (let i = 0; i < widgetIds.length; i++) {
        await db
          .update(dashboardWidgets)
          .set({ position: i })
          .where(and(eq(dashboardWidgets.id, widgetIds[i]), eq(dashboardWidgets.userId, userId)));
      }
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "reorderWidgets")];
    }
  }
}