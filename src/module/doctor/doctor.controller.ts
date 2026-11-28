/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { IdParam } from "@shared/schemas/params.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { DoctorService, type CreateDoctorInput, type DoctorListQuery } from "@module/doctor/doctor.service.ts";

class DoctorController {
 index = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, unknown, DoctorListQuery>,
   res: Response,
  ) => {
   const [data, err] = await DoctorService.list(req.query, req.medplum);
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 show = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
  const [data, err] = await DoctorService.get(req.params.id, req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 });

 create = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, CreateDoctorInput>,
   res: Response,
  ) => {
   const [data, err] = await DoctorService.create(req.body, req.medplum);
   if (err) throw err;
   res.status(201).json({ success: true, data });
  },
 );

 myPatients = asyncHandler(async (req: MedplumRequest, res: Response) => {
  const [data, err] = await DoctorService.myPatients(req.user.userId, req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 });

 update = asyncHandler(
  async (
   req: MedplumRequest<IdParam, unknown, CreateDoctorInput>,
   res: Response,
  ) => {
   const [data, err] = await DoctorService.update(req.params.id, req.body, req.medplum);
   if (err) throw err;
   res.json({ success: true, data });
  },
 );
}

export default new DoctorController();
