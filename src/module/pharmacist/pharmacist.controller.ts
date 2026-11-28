/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { PharmacistService } from "@module/pharmacist/pharmacist.service.ts";
import type {
  CreateMedicationRequestInput,
  CreateMedicationDispenseInput,
  CreateTaskInput,
  PharmacistListQuery,
} from "@module/pharmacist/pharmacist.service.ts";

export const listMedicationRequests = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, unknown, PharmacistListQuery>,
    res: Response,
  ) => {
    const [data, err] = await PharmacistService.listMedicationRequests(req.query, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getMedicationRequest = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await PharmacistService.getMedicationRequest(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createMedicationRequest = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, CreateMedicationRequestInput>,
    res: Response,
  ) => {
    const [data, err] = await PharmacistService.createMedicationRequest(req.body, req.medplum);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const listMedicationDispenses = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, unknown, PharmacistListQuery>,
    res: Response,
  ) => {
    const [data, err] = await PharmacistService.listMedicationDispenses(req.query, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getMedicationDispense = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await PharmacistService.getMedicationDispense(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createMedicationDispense = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, CreateMedicationDispenseInput>,
    res: Response,
  ) => {
    const [data, err] = await PharmacistService.createMedicationDispense(req.body, req.medplum);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const listTasks = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, unknown, PharmacistListQuery>,
    res: Response,
  ) => {
    const [data, err] = await PharmacistService.listTasks(req.query, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getTask = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await PharmacistService.getTask(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createTask = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, CreateTaskInput>,
    res: Response,
  ) => {
    const [data, err] = await PharmacistService.createTask(req.body, req.medplum);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const completeTask = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await PharmacistService.completeTask(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getPatientMedicationRequests = asyncHandler(
  async (req: MedplumRequest<{ patientId: string }>, res: Response) => {
    const [data, err] = await PharmacistService.getPatientMedicationRequests(
      req.params.patientId,
      req.medplum,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getPatientMedicationDispenses = asyncHandler(
  async (req: MedplumRequest<{ patientId: string }>, res: Response) => {
    const [data, err] = await PharmacistService.getPatientMedicationDispenses(
      req.params.patientId,
      req.medplum,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);