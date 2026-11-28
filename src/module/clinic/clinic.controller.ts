/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { ClinicService } from "@module/clinic/clinic.service.ts";
import type { ClinicBody } from "@module/clinic/clinic.service.ts";

export const getClinicSettings = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const [data, err] = await ClinicService.getClinicSettings(req.params.clinicId);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const updateClinicSettings = asyncHandler(
  async (
    req: MedplumRequest<{ clinicId: string }, unknown, ClinicBody>,
    res: Response,
  ) => {
    const [data, err] = await ClinicService.updateClinicSettings(
      req.params.clinicId,
      req.body,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const listShifts = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const [data, err] = await ClinicService.listShifts(req.params.clinicId);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createShift = asyncHandler(
  async (
    req: MedplumRequest<{ clinicId: string }, unknown, Record<string, unknown>>,
    res: Response,
  ) => {
    const [data, err] = await ClinicService.createShift(req.params.clinicId, req.body);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const getSchedule = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const [data, err] = await ClinicService.getSchedule(req.params.clinicId);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const listFacilities = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const [data, err] = await ClinicService.listFacilities(req.params.clinicId);
    if (err) throw err;
    res.json({ success: true, data });
  },
);