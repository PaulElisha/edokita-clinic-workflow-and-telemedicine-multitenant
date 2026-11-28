/** @format */

import { Router } from "express";
import { validate } from "@shared/middleware/validate.ts";
import { roleGuard } from "@shared/middleware/role-guard.ts";
import { authenticate } from "@shared/middleware/authenticate.ts";
import * as AnalyticsController from "@module/analytics/analytics.controller.ts";
import {
  auditLogQuerySchema,
  createReportSchema,
  updateReportSchema,
  createWidgetSchema,
  updateWidgetSchema,
  reorderWidgetsSchema,
  revenueAnalyticsQuerySchema,
  appointmentAnalyticsQuerySchema,
  clinicMetricsQuerySchema,
} from "@module/analytics/analytics.controller.ts";

const router = Router();

router.use(authenticate);

// Audit logs (admin only)
router.get(
  "/audit-logs",
  roleGuard("admin"),
  validate(auditLogQuerySchema, "query"),
  AnalyticsController.getAuditLogs,
);

// Platform metrics (admin only)
router.get(
  "/platform-metrics",
  roleGuard("admin"),
  AnalyticsController.getPlatformMetrics,
);

// Clinic metrics
router.get(
  "/clinics/:clinicId/metrics",
  roleGuard("admin", "clinic_manager"),
  validate(clinicMetricsQuerySchema, "query"),
  AnalyticsController.getClinicMetrics,
);

// Revenue analytics
router.get(
  "/revenue-analytics",
  roleGuard("admin", "clinic_manager"),
  validate(revenueAnalyticsQuerySchema, "query"),
  AnalyticsController.getRevenueAnalytics,
);

// Appointment analytics
router.get(
  "/appointment-analytics",
  roleGuard("admin", "clinic_manager"),
  validate(appointmentAnalyticsQuerySchema, "query"),
  AnalyticsController.getAppointmentAnalytics,
);

// Reports
router.post(
  "/reports",
  roleGuard("admin", "clinic_manager"),
  validate(createReportSchema, "body"),
  AnalyticsController.createReport,
);

router.get(
  "/reports",
  roleGuard("admin", "clinic_manager"),
  AnalyticsController.listReports,
);

router.get(
  "/reports/:id",
  roleGuard("admin", "clinic_manager"),
  AnalyticsController.getReport,
);

router.patch(
  "/reports/:id",
  roleGuard("admin", "clinic_manager"),
  validate(updateReportSchema, "body"),
  AnalyticsController.updateReport,
);

router.delete(
  "/reports/:id",
  roleGuard("admin", "clinic_manager"),
  AnalyticsController.deleteReport,
);

router.post(
  "/reports/:id/execute",
  roleGuard("admin", "clinic_manager"),
  AnalyticsController.executeReport,
);

router.get(
  "/reports/:id/executions",
  roleGuard("admin", "clinic_manager"),
  AnalyticsController.getReportExecutions,
);

// Dashboard Widgets
router.post(
  "/widgets",
  validate(createWidgetSchema, "body"),
  AnalyticsController.createWidget,
);

router.get(
  "/widgets",
  AnalyticsController.getUserWidgets,
);

router.patch(
  "/widgets/:id",
  validate(updateWidgetSchema, "body"),
  AnalyticsController.updateWidget,
);

router.delete(
  "/widgets/:id",
  AnalyticsController.deleteWidget,
);

router.post(
  "/widgets/reorder",
  validate(reorderWidgetsSchema, "body"),
  AnalyticsController.reorderWidgets,
);

export default router;