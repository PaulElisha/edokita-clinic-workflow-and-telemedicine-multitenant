/** @format */
import { validate } from "@middleware/validate.ts";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import {
  getClinicSettings,
  updateClinicSettings,
  listShifts,
  createShift,
  getSchedule,
  listFacilities,
} from "@module/clinic/clinic.controller.ts";
import { clinicBodySchema } from "@module/clinic/clinic.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

const router = Router();

router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

// Clinic entity operations (clinic staff with appropriate roles can access)
router.use(roleGuard("staff"));

router.get("/:clinicId/settings", getClinicSettings);
router.patch("/:clinicId/settings", validate(clinicBodySchema), updateClinicSettings);

router.get("/:clinicId/shifts", listShifts);
router.post("/:clinicId/shifts", createShift);

router.get("/:clinicId/schedule", getSchedule);

router.get("/:clinicId/facilities", listFacilities);

export default router;