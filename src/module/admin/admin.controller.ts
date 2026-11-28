/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { AdminService, type ClinicBody, type InviteClinicAdminInput, type CreateClinicInput } from "@module/admin/admin.service.ts";

class AdminController {
  stats = asyncHandler(async (req: MedplumRequest, res: Response) => {
    const [data, err] = await AdminService.stats(req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  });

  users = asyncHandler(async (_req: MedplumRequest, res: Response) => {
    const [data, err] = await AdminService.users();
    if (err) throw err;
    res.json({ success: true, data });
  });

  facilities = asyncHandler(async (req: MedplumRequest, res: Response) => {
    const [data, err] = await AdminService.facilities(req.medplum);
    if (err) throw err;
    res.json({ success: true, data });
  });

  clinics = asyncHandler(async (_req: MedplumRequest, res: Response) => {
    const [data, err] = await AdminService.listClinics();
    if (err) throw err;
    res.json({ success: true, data });
  });

  upsertClinic = asyncHandler(
    async (
      req: MedplumRequest<unknown, unknown, ClinicBody>,
      res: Response,
    ) => {
      const [data, err] = await AdminService.upsertClinic(req.body);
      if (err) throw err;
      res.status(201).json({ success: true, data });
    },
  );

  createClinic = asyncHandler(
    async (
      req: MedplumRequest<unknown, unknown, CreateClinicInput>,
      res: Response,
    ) => {
      const [data, err] = await AdminService.createClinic(req.body);
      if (err) throw err;
      res.status(201).json({ success: true, data });
    },
  );

  platformStats = asyncHandler(async (_req: MedplumRequest, res: Response) => {
    const [data, err] = await AdminService.getPlatformStats();
    if (err) throw err;
    res.json({ success: true, data });
  });

  inviteClinicAdmin = asyncHandler(
    async (
      req: MedplumRequest<{ clinicId: string }, unknown, InviteClinicAdminInput>,
      res: Response,
    ) => {
      const [data, err] = await AdminService.inviteClinicAdmin(req.params.clinicId, req.body);
      if (err) throw err;
      res.status(201).json({ success: true, data });
    },
  );
}

export default new AdminController();
