/** @format */

import type { Response } from "express";
import { z } from "zod";
import asyncHandler from "@shared/util/async-handler.ts";
import { AnalyticsService } from "@module/analytics/analytics.service.ts";
import type { MedplumRequest } from "@shared/http.ts";
import * as APIError from "@error/APIError.ts";
import { roleGuard } from "@shared/middleware/role-guard.ts";

export const auditLogQuerySchema = z.object({
  userId: z.string().uuid().optional(),
  clinicId: z.string().uuid().optional(),
  action: z.string().optional(),
  resourceType: z.string().optional(),
  resourceId: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  limit: z.coerce.number().int().positive().max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

export const createReportSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  type: z.enum(["revenue", "appointments", "patients", "prescriptions", "lab_orders", "staff_performance", "custom"]),
  clinicId: z.string().uuid().optional(),
  filters: z.record(z.unknown()).optional(),
  schedule: z.object({
    frequency: z.enum(["daily", "weekly", "monthly"]),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    recipients: z.array(z.string().email()).optional(),
  }).optional(),
  isActive: z.boolean().default(true),
});

export const updateReportSchema = createReportSchema.partial();

export const createWidgetSchema = z.object({
  widgetType: z.enum(["metric", "chart", "table", "list"]),
  title: z.string().min(1).max(100),
  config: z.record(z.unknown()),
  clinicId: z.string().uuid().optional(),
  position: z.number().int().default(0),
  size: z.enum(["small", "medium", "large", "full"]).default("medium"),
  isVisible: z.boolean().default(true),
});

export const updateWidgetSchema = createWidgetSchema.partial();

export const reorderWidgetsSchema = z.object({
  widgetIds: z.array(z.string().uuid()).min(1),
});

export const revenueAnalyticsQuerySchema = z.object({
  clinicId: z.string().uuid(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  groupBy: z.enum(["day", "week", "month"]).default("day"),
});

export const appointmentAnalyticsQuerySchema = z.object({
  clinicId: z.string().uuid(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
});

export const clinicMetricsQuerySchema = z.object({
  clinicId: z.string().uuid(),
});

export const getAuditLogs = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof auditLogQuerySchema>>, res: Response) => {
    const { userId, clinicId, action, resourceType, resourceId, startDate, endDate, limit, offset } = req.query;
    const [result, err] = await AnalyticsService.listAuditLogs({
      userId,
      clinicId,
      action,
      resourceType,
      resourceId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      limit,
      offset,
    });
    if (err) throw err;
    res.json({ success: true, data: result });
  },
);

export const getPlatformMetrics = asyncHandler(
  async (req: MedplumRequest, res: Response) => {
    const [metrics, err] = await AnalyticsService.getPlatformMetrics();
    if (err) throw err;
    res.json({ success: true, data: metrics });
  },
);

export const getClinicMetrics = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof clinicMetricsQuerySchema>>, res: Response) => {
    const { clinicId } = req.query;
    if (!clinicId) throw APIError.badRequest("clinicId is required");
    const [metrics, err] = await AnalyticsService.getClinicMetrics(clinicId);
    if (err) throw err;
    res.json({ success: true, data: metrics });
  },
);

export const getRevenueAnalytics = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof revenueAnalyticsQuerySchema>>, res: Response) => {
    const { clinicId, startDate, endDate, groupBy } = req.query;
    const [data, err] = await AnalyticsService.getRevenueAnalytics(
      clinicId,
      new Date(startDate),
      new Date(endDate),
      groupBy,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getAppointmentAnalytics = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof appointmentAnalyticsQuerySchema>>, res: Response) => {
    const { clinicId, startDate, endDate } = req.query;
    const [data, err] = await AnalyticsService.getAppointmentAnalytics(
      clinicId,
      new Date(startDate),
      new Date(endDate),
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createReport = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createReportSchema>>, res: Response) => {
    const [report, err] = await AnalyticsService.createReport({ ...req.body, createdBy: req.user.id });
    if (err) throw err;
    res.status(201).json({ success: true, data: report });
  },
);

export const getReport = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [report, err] = await AnalyticsService.getReport(req.params.id);
    if (err) throw err;
    if (!report) throw APIError.notFound("Report not found");
    res.json({ success: true, data: report });
  },
);

export const listReports = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, { clinicId?: string; activeOnly?: string }>, res: Response) => {
    const { clinicId, activeOnly } = req.query;
    const [reports, err] = await AnalyticsService.listReports(clinicId, activeOnly !== "false");
    if (err) throw err;
    res.json({ success: true, data: reports });
  },
);

export const updateReport = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateReportSchema>>, res: Response) => {
    const [report, err] = await AnalyticsService.updateReport(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: report });
  },
);

export const deleteReport = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await AnalyticsService.deleteReport(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const executeReport = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [execution, err] = await AnalyticsService.executeReport(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: execution });
  },
);

export const getReportExecutions = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [executions, err] = await AnalyticsService.getReportExecutions(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: executions });
  },
);

export const createWidget = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createWidgetSchema>>, res: Response) => {
    const [widget, err] = await AnalyticsService.createWidget({ ...req.body, userId: req.user.id });
    if (err) throw err;
    res.status(201).json({ success: true, data: widget });
  },
);

export const getUserWidgets = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, { clinicId?: string }>, res: Response) => {
    const { clinicId } = req.query;
    const [widgets, err] = await AnalyticsService.getUserWidgets(req.user.id, clinicId);
    if (err) throw err;
    res.json({ success: true, data: widgets });
  },
);

export const updateWidget = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateWidgetSchema>>, res: Response) => {
    const [widget, err] = await AnalyticsService.updateWidget(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: widget });
  },
);

export const deleteWidget = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await AnalyticsService.deleteWidget(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const reorderWidgets = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof reorderWidgetsSchema>>, res: Response) => {
    const [, err] = await AnalyticsService.reorderWidgets(req.user.id, req.body.widgetIds);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export default {
  getAuditLogs,
  getPlatformMetrics,
  getClinicMetrics,
  getRevenueAnalytics,
  getAppointmentAnalytics,
  createReport,
  getReport,
  listReports,
  updateReport,
  deleteReport,
  executeReport,
  getReportExecutions,
  createWidget,
  getUserWidgets,
  updateWidget,
  deleteWidget,
  reorderWidgets,
};