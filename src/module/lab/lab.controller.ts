/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { LabService, type CreateLabOrderInput, type CreateLabResultInput, type LabOrderListQuery, type LabResultListQuery, type LabResultParam } from "@module/lab/lab.service.ts";

class LabController {
 listOrders = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, unknown, LabOrderListQuery>,
   res: Response,
  ) => {
   const [data, err] = await LabService.listOrders(
    req.query,
    req.user,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 createOrder = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, CreateLabOrderInput>,
   res: Response,
  ) => {
   const [data, err] = await LabService.createOrder(
    req.body,
    req.user,
    req.medplum,
   );
   if (err) throw err;
   res.status(201).json({ success: true, data });
  },
 );

 listResults = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, unknown, LabResultListQuery>,
   res: Response,
  ) => {
   const [data, err] = await LabService.listResults(
    req.query,
    req.user,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 getResult = asyncHandler(
  async (req: MedplumRequest<LabResultParam>, res: Response) => {
   const [data, err] = await LabService.getResult(
    req.params.resultId,
    req.user,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 reviewResult = asyncHandler(
  async (req: MedplumRequest<LabResultParam>, res: Response) => {
   const [data, err] = await LabService.reviewResult(
    req.params.resultId,
    req.user,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 createResult = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, CreateLabResultInput>,
   res: Response,
  ) => {
   const [data, err] = await LabService.createResult(
    req.body,
    req.user,
    req.medplum,
   );
   if (err) throw err;
   res.status(201).json({ success: true, data });
  },
 );
}

export default new LabController();
