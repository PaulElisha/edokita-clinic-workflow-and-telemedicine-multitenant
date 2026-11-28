/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { NurseService } from "@module/nurse/nurse.service.ts";
import type {
 CreateVitalsInput,
 NurseListQuery,
} from "@module/nurse/nurse.service.ts";

export const listVitals = asyncHandler(
 async (
  req: MedplumRequest<unknown, unknown, unknown, NurseListQuery>,
  res: Response,
 ) => {
  const [data, err] = await NurseService.listVitals(req.query, req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 },
);

export const getVitals = asyncHandler(
 async (req: MedplumRequest<{ id: string }>, res: Response) => {
  const [data, err] = await NurseService.getVitals(req.params.id, req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 },
);

export const createVitals = asyncHandler(
 async (
  req: MedplumRequest<unknown, unknown, CreateVitalsInput>,
  res: Response,
 ) => {
  const [data, err] = await NurseService.createVitals(req.body, req.medplum);
  if (err) throw err;
  res.status(201).json({ success: true, data });
 },
);

export const updateVitals = asyncHandler(
 async (
  req: MedplumRequest<{ id: string }, unknown, CreateVitalsInput>,
  res: Response,
 ) => {
  const [data, err] = await NurseService.updateVitals(
   req.params.id,
   req.body,
   req.medplum,
  );
  if (err) throw err;
  res.json({ success: true, data });
 },
);

export const getPatientVitals = asyncHandler(
 async (req: MedplumRequest<{ patientId: string }>, res: Response) => {
  const [data, err] = await NurseService.getPatientVitals(
   req.params.patientId,
   req.medplum,
  );
  if (err) throw err;
  res.json({ success: true, data });
 },
);
