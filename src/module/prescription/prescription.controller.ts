/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { IdParam } from "@shared/schemas/params.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { PrescriptionService, type CreatePrescriptionInput, type PrescriptionListQuery } from "@module/prescription/prescription.service.ts";

class PrescriptionController {
 list = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, unknown, PrescriptionListQuery>,
   res: Response,
  ) => {
   const [data, err] = await PrescriptionService.list(req.query, req.user, req.medplum);
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 get = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
  const [data, err] = await PrescriptionService.get(req.params.id, req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 });

 create = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, CreatePrescriptionInput>,
   res: Response,
  ) => {
   const [data, err] = await PrescriptionService.create(req.body, req.medplum);
   if (err) throw err;
   res.status(201).json({ success: true, data });
  },
 );

 remove = asyncHandler(
  async (
   req: MedplumRequest<IdParam, unknown, unknown, { patientId?: string }>,
   res: Response,
  ) => {
   const [data, err] = await PrescriptionService.remove(req.params.id, req.query.patientId, req.medplum);
   if (err) throw err;
   res.json({ success: true, data });
  },
 );
}

export default new PrescriptionController();
