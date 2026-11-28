/** @format */

import type { Response } from "express";
import { z } from "zod";
import asyncHandler from "@shared/util/async-handler.ts";
import { LabMarketplaceService } from "@module/lab-marketplace/lab-marketplace.service.ts";
import type { MedplumRequest } from "@shared/http.ts";
import * as APIError from "@error/APIError.ts";

export const createLabTestSchema = z.object({
  clinicId: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  loincCode: z.string().optional(),
  priceNgn: z.number().int().positive().optional(),
  priceCad: z.number().int().positive().optional(),
  priceUsd: z.number().int().positive().optional(),
  currency: z.enum(["NGN", "CAD", "USD"]).default("NGN"),
  sampleType: z.string().optional(),
  preparationInstructions: z.string().optional(),
  turnaroundHours: z.number().int().positive().default(24),
  homeCollectionAvailable: z.boolean().default(false),
  homeCollectionFeeNgn: z.number().int().positive().optional(),
  homeCollectionFeeCad: z.number().int().positive().optional(),
  homeCollectionFeeUsd: z.number().int().positive().optional(),
});

export const updateLabTestSchema = createLabTestSchema.partial();

export const createLabPackageSchema = z.object({
  clinicId: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().optional(),
  testIds: z.array(z.string().uuid()).min(1),
  priceNgn: z.number().int().positive().optional(),
  priceCad: z.number().int().positive().optional(),
  priceUsd: z.number().int().positive().optional(),
  currency: z.enum(["NGN", "CAD", "USD"]).default("NGN"),
  discountPercent: z.number().int().min(0).max(100).default(0),
});

export const updateLabPackageSchema = createLabPackageSchema.partial();

export const createLabOrderSchema = z.object({
  patientId: z.string().uuid(),
  clinicId: z.string().uuid(),
  practitionerId: z.string().uuid().optional(),
  collectionType: z.enum(["lab_visit", "home_collection"]).default("lab_visit"),
  scheduledAt: z.string().datetime().optional(),
  address: z.object({
    street: z.string(),
    city: z.string(),
    state: z.string(),
    country: z.string(),
    postalCode: z.string().optional(),
  }).optional(),
  items: z.array(z.object({
    testId: z.string().uuid(),
    quantity: z.number().int().positive().default(1),
  })).min(1),
  currency: z.enum(["NGN", "CAD", "USD"]).default("NGN"),
  notes: z.string().optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(["pending", "confirmed", "collected", "processing", "completed", "cancelled"]),
});

export const createLabResultSchema = z.object({
  orderId: z.string().uuid(),
  orderItemId: z.string().uuid(),
  patientId: z.string().uuid(),
  clinicId: z.string().uuid(),
  practitionerId: z.string().uuid().optional(),
  medplumDiagnosticReportId: z.string().optional(),
  pdfUrl: z.string().url().optional(),
  pdfStorageKey: z.string().optional(),
  observations: z.array(z.object({
    code: z.string(),
    display: z.string(),
    value: z.union([z.string(), z.number()]),
    unit: z.string().optional(),
    referenceRange: z.string().optional(),
    flag: z.enum(["normal", "high", "low", "critical"]).optional(),
  })).optional(),
  status: z.enum(["draft", "verified", "final", "amended"]).default("draft"),
  notes: z.string().optional(),
});

export const updateLabResultSchema = createLabResultSchema.partial();

export const verifyLabResultSchema = z.object({
  status: z.enum(["verified", "final", "amended"]).default("verified"),
});

export const createTimeSlotSchema = z.object({
  clinicId: z.string().uuid(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  slotDurationMinutes: z.number().int().positive().default(30),
  maxAppointmentsPerSlot: z.number().int().positive().default(1),
});

export const getAvailableSlotsSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const createLabTest = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createLabTestSchema>>, res: Response) => {
    const [test, err] = await LabMarketplaceService.createLabTest(req.body);
    if (err) throw err;
    res.status(201).json({ success: true, data: test });
  },
);

export const getLabTest = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [test, err] = await LabMarketplaceService.getLabTest(req.params.id);
    if (err) throw err;
    if (!test) throw APIError.notFound("Lab test not found");
    res.json({ success: true, data: test });
  },
);

export const listLabTests = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const { clinicId } = req.params;
    const { category, activeOnly } = req.query;
    const [tests, err] = await LabMarketplaceService.listLabTests(
      clinicId,
      category as string,
      activeOnly !== "false",
    );
    if (err) throw err;
    res.json({ success: true, data: tests });
  },
);

export const updateLabTest = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateLabTestSchema>>, res: Response) => {
    const [test, err] = await LabMarketplaceService.updateLabTest(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: test });
  },
);

export const deleteLabTest = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await LabMarketplaceService.deleteLabTest(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const createLabPackage = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createLabPackageSchema>>, res: Response) => {
    const [pkg, err] = await LabMarketplaceService.createLabPackage(req.body);
    if (err) throw err;
    res.status(201).json({ success: true, data: pkg });
  },
);

export const getLabPackage = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [pkg, err] = await LabMarketplaceService.getLabPackage(req.params.id);
    if (err) throw err;
    if (!pkg) throw APIError.notFound("Lab package not found");
    res.json({ success: true, data: pkg });
  },
);

export const listLabPackages = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const { clinicId } = req.params;
    const { activeOnly } = req.query;
    const [packages, err] = await LabMarketplaceService.listLabPackages(clinicId, activeOnly !== "false");
    if (err) throw err;
    res.json({ success: true, data: packages });
  },
);

export const updateLabPackage = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateLabPackageSchema>>, res: Response) => {
    const [pkg, err] = await LabMarketplaceService.updateLabPackage(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: pkg });
  },
);

export const deleteLabPackage = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await LabMarketplaceService.deleteLabPackage(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const createLabOrder = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createLabOrderSchema>>, res: Response) => {
    const [order, err] = await LabMarketplaceService.createLabOrder(req.body as any);
    if (err) throw err;
    res.status(201).json({ success: true, data: order });
  },
);

export const getLabOrder = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const { includeItems } = req.query;
    if (includeItems === "true") {
      const [result, err] = await LabMarketplaceService.getLabOrderWithItems(req.params.id);
      if (err) throw err;
      if (!result) throw APIError.notFound("Lab order not found");
      res.json({ success: true, data: result });
    } else {
      const [order, err] = await LabMarketplaceService.getLabOrder(req.params.id);
      if (err) throw err;
      if (!order) throw APIError.notFound("Lab order not found");
      res.json({ success: true, data: order });
    }
  },
);

export const listLabOrders = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const { clinicId } = req.params;
    const { patientId, status } = req.query;
    const [orders, err] = await LabMarketplaceService.listLabOrders(clinicId, patientId as string, status as string);
    if (err) throw err;
    res.json({ success: true, data: orders });
  },
);

export const updateLabOrderStatus = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateOrderStatusSchema>>, res: Response) => {
    const [order, err] = await LabMarketplaceService.updateLabOrderStatus(req.params.id, req.body.status);
    if (err) throw err;
    res.json({ success: true, data: order });
  },
);

export const assignCollector = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, { collectorId: string }>, res: Response) => {
    const { collectorId } = req.body;
    const [order, err] = await LabMarketplaceService.assignCollector(req.params.id, collectorId);
    if (err) throw err;
    res.json({ success: true, data: order });
  },
);

export const createLabResult = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createLabResultSchema>>, res: Response) => {
    const [result, err] = await LabMarketplaceService.createLabResult(req.body);
    if (err) throw err;
    res.status(201).json({ success: true, data: result });
  },
);

export const getLabResult = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [result, err] = await LabMarketplaceService.getLabResult(req.params.id);
    if (err) throw err;
    if (!result) throw APIError.notFound("Lab result not found");
    res.json({ success: true, data: result });
  },
);

export const listLabResults = asyncHandler(
  async (req: MedplumRequest<{ orderId: string }>, res: Response) => {
    const [results, err] = await LabMarketplaceService.listLabResults(req.params.orderId);
    if (err) throw err;
    res.json({ success: true, data: results });
  },
);

export const updateLabResult = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateLabResultSchema>>, res: Response) => {
    const [result, err] = await LabMarketplaceService.updateLabResult(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: result });
  },
);

export const verifyLabResult = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof verifyLabResultSchema>>, res: Response) => {
    const verifiedBy = req.user.id;
    const [result, err] = await LabMarketplaceService.verifyLabResult(req.params.id, verifiedBy, req.body.status);
    if (err) throw err;
    res.json({ success: true, data: result });
  },
);

export const createTimeSlot = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createTimeSlotSchema>>, res: Response) => {
    const [slot, err] = await LabMarketplaceService.createTimeSlot(req.body);
    if (err) throw err;
    res.status(201).json({ success: true, data: slot });
  },
);

export const listTimeSlots = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const { clinicId } = req.params;
    const { dayOfWeek } = req.query;
    const [slots, err] = await LabMarketplaceService.listTimeSlots(clinicId, dayOfWeek ? parseInt(dayOfWeek as string) : undefined);
    if (err) throw err;
    res.json({ success: true, data: slots });
  },
);

export const getAvailableSlots = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }, unknown, unknown, z.infer<typeof getAvailableSlotsSchema>>, res: Response) => {
    const { clinicId } = req.params;
    const { date } = req.query;
    const [slots, err] = await LabMarketplaceService.getAvailableSlots(clinicId, date);
    if (err) throw err;
    res.json({ success: true, data: slots });
  },
);

export default {
  createLabTest,
  getLabTest,
  listLabTests,
  updateLabTest,
  deleteLabTest,
  createLabPackage,
  getLabPackage,
  listLabPackages,
  updateLabPackage,
  deleteLabPackage,
  createLabOrder,
  getLabOrder,
  listLabOrders,
  updateLabOrderStatus,
  assignCollector,
  createLabResult,
  getLabResult,
  listLabResults,
  updateLabResult,
  verifyLabResult,
  createTimeSlot,
  listTimeSlots,
  getAvailableSlots,
};