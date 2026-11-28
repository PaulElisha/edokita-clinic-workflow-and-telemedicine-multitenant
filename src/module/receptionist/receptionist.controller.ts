/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { ReceptionistService } from "@module/receptionist/receptionist.service.ts";
import type {
  CreateAppointmentInput,
  RegisterPatientInput,
  ReceptionistListQuery,
} from "@module/receptionist/receptionist.service.ts";

export const listAppointments = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, unknown, ReceptionistListQuery>,
    res: Response,
  ) => {
    const [data, err] = await ReceptionistService.listAppointments(req.query, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getAppointment = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await ReceptionistService.getAppointment(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createAppointment = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, CreateAppointmentInput>,
    res: Response,
  ) => {
    const [data, err] = await ReceptionistService.createAppointment(req.body, req.medplum);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const updateAppointment = asyncHandler(
  async (
    req: MedplumRequest<{ id: string }, unknown, CreateAppointmentInput>,
    res: Response,
  ) => {
    const [data, err] = await ReceptionistService.updateAppointment(
      req.params.id,
      req.body,
      req.medplum,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const cancelAppointment = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await ReceptionistService.cancelAppointment(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const registerPatient = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, RegisterPatientInput>,
    res: Response,
  ) => {
    const [data, err] = await ReceptionistService.registerPatient(req.body, req.medplum);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const checkInPatient = asyncHandler(
  async (req: MedplumRequest<{ appointmentId: string }>, res: Response) => {
    const [data, err] = await ReceptionistService.checkInPatient(
      req.params.appointmentId,
      req.medplum,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getPatientAppointments = asyncHandler(
  async (req: MedplumRequest<{ patientId: string }>, res: Response) => {
    const [data, err] = await ReceptionistService.getPatientAppointments(
      req.params.patientId,
      req.medplum,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);