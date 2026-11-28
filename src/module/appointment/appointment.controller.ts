/** @format */

import asyncHandler from "@shared/util/async-handler.ts";
import type { IdParam } from "@shared/schemas/params.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { AppointmentService, type AppointmentListQuery, type CreateAppointmentInput, type RescheduleAppointmentInput, type SlotsQuery, type UpdateAppointmentInput } from "@module/appointment/appointment.service.ts";

class AppointmentController {
 getAppointments = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, unknown, AppointmentListQuery>,
   res: Response,
  ) => {
   const [data, err] = await AppointmentService.getAppointments(
    req.query,
    req.user,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 categories = asyncHandler(async (req: MedplumRequest, res: Response) => {
  const [data, err] = await AppointmentService.categories(req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 });

 slots = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, unknown, SlotsQuery>,
   res: Response,
  ) => {
   const [data, err] = await AppointmentService.slots(req.query, req.medplum);
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 getAppointment = asyncHandler(
  async (req: MedplumRequest<IdParam>, res: Response) => {
   const [data, err] = await AppointmentService.getAppointment(req.params.id, req.medplum);
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 create = asyncHandler(
  async (
   req: MedplumRequest<unknown, unknown, CreateAppointmentInput>,
   res: Response,
  ) => {
   const [data, err] = await AppointmentService.create(req.body, req.user, req.medplum);
   if (err) throw err;
   res.status(201).json({ success: true, data });
  },
 );

 updateAppointment = asyncHandler(
  async (
   req: MedplumRequest<IdParam, unknown, UpdateAppointmentInput>,
   res: Response,
  ) => {
   const [data, err] = await AppointmentService.updateAppointment(
    req.params.id,
    req.body,
    req.user.id,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 accept = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
  const [data, err] = await AppointmentService.accept(
   req.params.id,
   req.user.id,
   req.medplum,
  );
  if (err) throw err;
  res.json({ success: true, data });
 });

 confirm = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
  const [data, err] = await AppointmentService.confirm(
   req.params.id,
   req.user.id,
   req.medplum,
  );
  if (err) throw err;
  res.json({ success: true, data });
 });

 reschedule = asyncHandler(
  async (
   req: MedplumRequest<IdParam, unknown, RescheduleAppointmentInput>,
   res: Response,
  ) => {
   const [data, err] = await AppointmentService.reschedule(
    req.params.id,
    req.body,
    req.user.id,
    req.medplum,
   );
   if (err) throw err;
   res.json({ success: true, data });
  },
 );

 done = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
  const [data, err] = await AppointmentService.done(req.params.id, req.user.id, req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 });

 cancel = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
  const [data, err] = await AppointmentService.cancel(
   req.params.id,
   req.user.id,
   req.medplum,
  );
  if (err) throw err;
  res.json({ success: true, data });
 });

 remove = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
  const [data, err] = await AppointmentService.remove(req.params.id, req.user, req.medplum);
  if (err) throw err;
  res.json({ success: true, data });
 });
}

export default new AppointmentController();
