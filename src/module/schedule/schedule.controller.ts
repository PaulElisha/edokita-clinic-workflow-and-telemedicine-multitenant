/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Request, Response } from "express";
import * as APIError from "@error/APIError.ts";
import { ScheduleService, type PractitionerParam, type UpdateScheduleInput } from "@module/schedule/schedule.service.ts";
import { MedplumSchedulingService, type AvailabilityQuery, type BookingBody } from "@module/schedule/medplum-scheduling.service.ts";

class ScheduleController {
 list = asyncHandler(
  async (req: Request<PractitionerParam>, res: Response) => {
   const [data, err] = await ScheduleService.list(
    req.params.practitionerId,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 updateSchedule = asyncHandler(
  async (
   req: Request<PractitionerParam, unknown, UpdateScheduleInput>,
   res: Response,
  ) => {
   const [data, err] = await ScheduleService.updateSchedule(
    req.params.practitionerId,
    req.body,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 availability = asyncHandler(
  async (
   req: MedplumRequest<
    PractitionerParam,
    unknown,
    unknown,
    AvailabilityQuery
   >,
   res: Response,
  ) => {
   const [data, err] = await MedplumSchedulingService.findAvailability(
    req.params.practitionerId,
    req.query,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 book = asyncHandler(
  async (
   req: MedplumRequest<PractitionerParam, unknown, BookingBody>,
   res: Response,
  ) => {
   const patientId =
    req.user.medplum.patientId ?? req.body.patientId;
   if (!patientId) {
    throw APIError.badRequest("patientId is required");
   }
   const [data, err] = await MedplumSchedulingService.book(
    req.params.practitionerId,
    { ...req.body, patientId },
    req.medplum,
   );
   if (err) throw err;
   res.status(201).json({ success: true, data });
  },
 );
}

export default new ScheduleController();
