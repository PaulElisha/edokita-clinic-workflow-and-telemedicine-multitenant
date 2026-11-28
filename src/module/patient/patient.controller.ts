/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { IdParam } from "@shared/schemas/params.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import {
 PatientService,
 type CreatePatientInput,
 type PatientListQuery,
} from "@module/patient/patient.service.ts";

class PatientController {
 index = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, unknown, PatientListQuery>,
   res: Response,
  ) => {
   const [data, err] = await PatientService.list(req.query, req.medplum);
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 show = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
  const [data, err] = await PatientService.get(req.params.id, req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 });

 create = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, CreatePatientInput>,
   res: Response,
  ) => {
   const [data, err] = await PatientService.create(req.body, req.medplum);
   if (err) throw err;
   res.status(201).json({ success: true, data });
  },
 );

 update = asyncHandler(
  async (
   req: MedplumRequest<IdParam, unknown, CreatePatientInput>,
   res: Response,
  ) => {
   const [data, err] = await PatientService.update(
    req.params.id,
    req.body,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );
}

export default new PatientController();
