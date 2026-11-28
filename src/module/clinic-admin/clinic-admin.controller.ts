/** @format */
import asyncHandler from "@shared/util/async-handler.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { ClinicAdminService } from "@module/clinic-admin/clinic-admin.service.ts";
import type {
  ClinicAdminStaffInviteInput,
  ClinicAdminStaffParams,
  ClinicAdminStaffUpdateInput,
} from "@module/clinic-admin/clinic-admin.service.ts";

export const inviteStaff = asyncHandler(
  async (
    req: MedplumRequest<ClinicAdminStaffParams, unknown, ClinicAdminStaffInviteInput>,
    res: Response,
  ) => {
    const [data, err] = await ClinicAdminService.inviteStaff(
      req.params.clinicId,
      req.body,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const listStaff = asyncHandler(
  async (req: MedplumRequest<ClinicAdminStaffParams>, res: Response) => {
    const [data, err] = await ClinicAdminService.listStaff(req.params.clinicId);
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const updateStaff = asyncHandler(
  async (
    req: MedplumRequest<ClinicAdminStaffParams & { staffId: string }, unknown, ClinicAdminStaffUpdateInput>,
    res: Response,
  ) => {
    const [data, err] = await ClinicAdminService.updateStaff(
      req.params.clinicId,
      req.params.staffId,
      req.body,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);

export const removeStaff = asyncHandler(
  async (
    req: MedplumRequest<ClinicAdminStaffParams & { staffId: string }>,
    res: Response,
  ) => {
    const [data, err] = await ClinicAdminService.removeStaff(
      req.params.clinicId,
      req.params.staffId,
    );
    if (err) throw err;
    res.json({ success: true, data });
  },
);