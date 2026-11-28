/** @format */
import { validate } from "@middleware/validate.ts";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import {
  inviteStaff,
  listStaff,
  updateStaff,
  removeStaff,
} from "@module/clinic-admin/clinic-admin.controller.ts";
import {
  clinicAdminStaffInviteSchema,
  clinicAdminStaffParamsSchema,
  clinicAdminStaffUpdateSchema,
} from "@module/clinic-admin/clinic-admin.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

const router = Router();

router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

// All clinic-admin routes require clinic_manager role
router.use(roleGuard("clinic_manager"));

router.post(
  "/:clinicId/staff/invite",
  validate(clinicAdminStaffParamsSchema, "params"),
  validate(clinicAdminStaffInviteSchema),
  inviteStaff,
);

router.get(
  "/:clinicId/staff",
  validate(clinicAdminStaffParamsSchema, "params"),
  listStaff,
);

router.patch(
  "/:clinicId/staff/:staffId",
  validate(clinicAdminStaffParamsSchema, "params"),
  validate(clinicAdminStaffUpdateSchema),
  updateStaff,
);

router.delete(
  "/:clinicId/staff/:staffId",
  validate(clinicAdminStaffParamsSchema, "params"),
  removeStaff,
);

export default router;