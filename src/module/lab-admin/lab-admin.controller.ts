/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { LabAdminService } from "@module/lab-admin/lab-admin.service.ts";
import type {
  CreateLabOrderInput,
  CreateDiagnosticReportInput,
  CreateSpecimenInput,
  LabAdminListQuery,
} from "@module/lab-admin/lab-admin.service.ts";

export const listLabOrders = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, LabAdminListQuery>, res: Response) => {
    const [data, err] = await LabAdminService.listLabOrders(req.query, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getLabOrder = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await LabAdminService.getLabOrder(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createLabOrder = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, CreateLabOrderInput>,
    res: Response,
  ) => {
    const [data, err] = await LabAdminService.createLabOrder(req.body, req.medplum);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const listDiagnosticReports = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, LabAdminListQuery>, res: Response) => {
    const [data, err] = await LabAdminService.listDiagnosticReports(req.query, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getDiagnosticReport = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await LabAdminService.getDiagnosticReport(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createDiagnosticReport = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, CreateDiagnosticReportInput>,
    res: Response,
  ) => {
    const [data, err] = await LabAdminService.createDiagnosticReport(req.body, req.medplum);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const listSpecimens = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, LabAdminListQuery>, res: Response) => {
    const [data, err] = await LabAdminService.listSpecimens(req.query, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getSpecimen = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [data, err] = await LabAdminService.getSpecimen(req.params.id, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const createSpecimen = asyncHandler(
  async (
    req: MedplumRequest<unknown, unknown, CreateSpecimenInput>,
    res: Response,
  ) => {
    const [data, err] = await LabAdminService.createSpecimen(req.body, req.medplum);
    if (err) throw err;
    res.status(201).json({ success: true, data });
  },
);

export const getPatientLabOrders = asyncHandler(
  async (req: MedplumRequest<{ patientId: string }>, res: Response) => {
    const [data, err] = await LabAdminService.getPatientLabOrders(req.params.patientId, req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const getPatientDiagnosticReports = asyncHandler(
  async (req: MedplumRequest<{ patientId: string }>, res: Response) => {
    const [data, err] = await LabAdminService.getPatientDiagnosticReports(
      req.params.patientId,
      req.medplum,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);