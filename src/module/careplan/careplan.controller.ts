/** @format */

import type { Response } from "express";
import { z } from "zod";
import asyncHandler from "@shared/util/async-handler.ts";
import { CarePlanService } from "@module/careplan/careplan.service.ts";
import type { MedplumRequest } from "@shared/http.ts";
import * as APIError from "@error/APIError.ts";

export const createEpisodeSchema = z.object({
  patientId: z.string().uuid(),
  clinicId: z.string().uuid(),
  managingPractitionerId: z.string().uuid().optional(),
  type: z.string().min(1),
  diagnosis: z.array(z.any()).optional(),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime().optional(),
  status: z.enum(["planned", "active", "onhold", "finished", "cancelled"]).default("planned"),
  priority: z.number().int().default(1),
  notes: z.string().optional(),
});

export const updateEpisodeSchema = createEpisodeSchema.partial();

export const createCarePlanSchema = z.object({
  episodeOfCareId: z.string().uuid(),
  patientId: z.string().uuid(),
  clinicId: z.string().uuid(),
  practitionerId: z.string().uuid().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  category: z.array(z.any()).optional(),
  status: z.enum(["draft", "active", "on-hold", "revoked", "completed", "entered-in-error"]).default("draft"),
  intent: z.enum(["proposal", "plan", "order", "option"]).default("plan"),
  periodStart: z.string().datetime().optional(),
  periodEnd: z.string().datetime().optional(),
});

export const updateCarePlanSchema = createCarePlanSchema.partial();

export const createGoalSchema = z.object({
  carePlanId: z.string().uuid(),
  patientId: z.string().uuid(),
  clinicId: z.string().uuid(),
  practitionerId: z.string().uuid().optional(),
  description: z.string().min(1),
  target: z.array(z.any()).optional(),
  status: z.enum(["proposed", "planned", "accepted", "active", "on-hold", "completed", "cancelled", "entered-in-error", "rejected"]).default("proposed"),
  priority: z.number().int().default(1),
  startDate: z.string().datetime().optional(),
  dueDate: z.string().datetime().optional(),
  outcome: z.array(z.any()).optional(),
});

export const updateGoalSchema = createGoalSchema.partial();

export const createEpisodeOfCare = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createEpisodeSchema>>, res: Response) => {
    const data = {
      ...req.body,
      periodStart: new Date(req.body.periodStart),
      periodEnd: req.body.periodEnd ? new Date(req.body.periodEnd) : undefined,
    };
    const [episode, err] = await CarePlanService.createEpisodeOfCare(data);
    if (err) throw err;
    res.status(201).json({ success: true, data: episode });
  },
);

export const getEpisodeOfCare = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [episode, err] = await CarePlanService.getEpisodeOfCare(req.params.id);
    if (err) throw err;
    if (!episode) throw APIError.notFound("Episode of care not found");
    res.json({ success: true, data: episode });
  },
);

export const listEpisodesOfCare = asyncHandler(
  async (req: MedplumRequest<{ patientId: string; clinicId: string }>, res: Response) => {
    const { patientId, clinicId } = req.params;
    const { status } = req.query;
    const [episodes, err] = await CarePlanService.listEpisodesOfCare(patientId, clinicId, status as string);
    if (err) throw err;
    res.json({ success: true, data: episodes });
  },
);

export const updateEpisodeOfCare = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateEpisodeSchema>>, res: Response) => {
    const data = {
      ...req.body,
      periodStart: req.body.periodStart ? new Date(req.body.periodStart) : undefined,
      periodEnd: req.body.periodEnd ? new Date(req.body.periodEnd) : undefined,
    };
    const [episode, err] = await CarePlanService.updateEpisodeOfCare(req.params.id, data);
    if (err) throw err;
    res.json({ success: true, data: episode });
  },
);

export const createCarePlan = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createCarePlanSchema>>, res: Response) => {
    const data = {
      ...req.body,
      periodStart: req.body.periodStart ? new Date(req.body.periodStart) : undefined,
      periodEnd: req.body.periodEnd ? new Date(req.body.periodEnd) : undefined,
    };
    const [carePlan, err] = await CarePlanService.createCarePlan(data);
    if (err) throw err;
    res.status(201).json({ success: true, data: carePlan });
  },
);

export const getCarePlan = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [carePlan, err] = await CarePlanService.getCarePlan(req.params.id);
    if (err) throw err;
    if (!carePlan) throw APIError.notFound("Care plan not found");
    res.json({ success: true, data: carePlan });
  },
);

export const listCarePlans = asyncHandler(
  async (req: MedplumRequest<{ episodeOfCareId: string; clinicId: string }>, res: Response) => {
    const { episodeOfCareId, clinicId } = req.params;
    const { status } = req.query;
    const [carePlans, err] = await CarePlanService.listCarePlans(episodeOfCareId, clinicId, status as string);
    if (err) throw err;
    res.json({ success: true, data: carePlans });
  },
);

export const updateCarePlan = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateCarePlanSchema>>, res: Response) => {
    const data = {
      ...req.body,
      periodStart: req.body.periodStart ? new Date(req.body.periodStart) : undefined,
      periodEnd: req.body.periodEnd ? new Date(req.body.periodEnd) : undefined,
    };
    const [carePlan, err] = await CarePlanService.updateCarePlan(req.params.id, data);
    if (err) throw err;
    res.json({ success: true, data: carePlan });
  },
);

export const createGoal = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createGoalSchema>>, res: Response) => {
    const data = {
      ...req.body,
      startDate: req.body.startDate ? new Date(req.body.startDate) : undefined,
      dueDate: req.body.dueDate ? new Date(req.body.dueDate) : undefined,
    };
    const [goal, err] = await CarePlanService.createGoal(data);
    if (err) throw err;
    res.status(201).json({ success: true, data: goal });
  },
);

export const getGoal = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [goal, err] = await CarePlanService.getGoal(req.params.id);
    if (err) throw err;
    if (!goal) throw APIError.notFound("Goal not found");
    res.json({ success: true, data: goal });
  },
);

export const listGoals = asyncHandler(
  async (req: MedplumRequest<{ carePlanId: string; clinicId: string }>, res: Response) => {
    const { carePlanId, clinicId } = req.params;
    const { status } = req.query;
    const [goals, err] = await CarePlanService.listGoals(carePlanId, clinicId, status as string);
    if (err) throw err;
    res.json({ success: true, data: goals });
  },
);

export const updateGoal = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateGoalSchema>>, res: Response) => {
    const data = {
      ...req.body,
      startDate: req.body.startDate ? new Date(req.body.startDate) : undefined,
      dueDate: req.body.dueDate ? new Date(req.body.dueDate) : undefined,
    };
    const [goal, err] = await CarePlanService.updateGoal(req.params.id, data);
    if (err) throw err;
    res.json({ success: true, data: goal });
  },
);

export const syncEpisodeToMedplum = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const { id } = req.params;
    const [medplumId, err] = await CarePlanService.syncEpisodeOfCareToMedplum(id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data: { medplumId } });
  },
);

export const syncCarePlanToMedplum = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const { id } = req.params;
    const [medplumId, err] = await CarePlanService.syncCarePlanToMedplum(id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data: { medplumId } });
  },
);

export const syncGoalToMedplum = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const { id } = req.params;
    const [medplumId, err] = await CarePlanService.syncGoalToMedplum(id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data: { medplumId } });
  },
);

export default {
  createEpisodeOfCare,
  getEpisodeOfCare,
  listEpisodesOfCare,
  updateEpisodeOfCare,
  createCarePlan,
  getCarePlan,
  listCarePlans,
  updateCarePlan,
  createGoal,
  getGoal,
  listGoals,
  updateGoal,
  syncEpisodeToMedplum,
  syncCarePlanToMedplum,
  syncGoalToMedplum,
};