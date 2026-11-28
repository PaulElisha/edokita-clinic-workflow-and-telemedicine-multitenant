/** @format */

import { Router } from "express";
import { validate } from "@shared/middleware/validate.ts";
import { roleGuard } from "@shared/middleware/role-guard.ts";
import { authenticate } from "@shared/middleware/authenticate.ts";
import * as CarePlanController from "@module/careplan/careplan.controller.ts";
import {
  createEpisodeSchema,
  updateEpisodeSchema,
  createCarePlanSchema,
  updateCarePlanSchema,
  createGoalSchema,
  updateGoalSchema,
} from "@module/careplan/careplan.controller.ts";

const router = Router();

router.use(authenticate);

// EpisodeOfCare routes
router.post(
  "/episodes-of-care",
  roleGuard("doctor", "clinic_manager"),
  validate(createEpisodeSchema, "body"),
  CarePlanController.createEpisodeOfCare,
);

router.get(
  "/episodes-of-care/:id",
  roleGuard("doctor", "nurse", "clinic_manager", "patient"),
  CarePlanController.getEpisodeOfCare,
);

router.get(
  "/patients/:patientId/clinics/:clinicId/episodes-of-care",
  roleGuard("doctor", "nurse", "clinic_manager", "patient"),
  CarePlanController.listEpisodesOfCare,
);

router.patch(
  "/episodes-of-care/:id",
  roleGuard("doctor", "clinic_manager"),
  validate(updateEpisodeSchema, "body"),
  CarePlanController.updateEpisodeOfCare,
);

// CarePlan routes
router.post(
  "/care-plans",
  roleGuard("doctor", "clinic_manager"),
  validate(createCarePlanSchema, "body"),
  CarePlanController.createCarePlan,
);

router.get(
  "/care-plans/:id",
  roleGuard("doctor", "nurse", "clinic_manager", "patient"),
  CarePlanController.getCarePlan,
);

router.get(
  "/episodes-of-care/:episodeOfCareId/clinics/:clinicId/care-plans",
  roleGuard("doctor", "nurse", "clinic_manager", "patient"),
  CarePlanController.listCarePlans,
);

router.patch(
  "/care-plans/:id",
  roleGuard("doctor", "clinic_manager"),
  validate(updateCarePlanSchema, "body"),
  CarePlanController.updateCarePlan,
);

// Goal routes
router.post(
  "/goals",
  roleGuard("doctor", "clinic_manager"),
  validate(createGoalSchema, "body"),
  CarePlanController.createGoal,
);

router.get(
  "/goals/:id",
  roleGuard("doctor", "nurse", "clinic_manager", "patient"),
  CarePlanController.getGoal,
);

router.get(
  "/care-plans/:carePlanId/clinics/:clinicId/goals",
  roleGuard("doctor", "nurse", "clinic_manager", "patient"),
  CarePlanController.listGoals,
);

router.patch(
  "/goals/:id",
  roleGuard("doctor", "clinic_manager"),
  validate(updateGoalSchema, "body"),
  CarePlanController.updateGoal,
);

// Medplum sync routes
router.post(
  "/episodes-of-care/:id/sync",
  roleGuard("doctor", "clinic_manager"),
  CarePlanController.syncEpisodeToMedplum,
);

router.post(
  "/care-plans/:id/sync",
  roleGuard("doctor", "clinic_manager"),
  CarePlanController.syncCarePlanToMedplum,
);

router.post(
  "/goals/:id/sync",
  roleGuard("doctor", "clinic_manager"),
  CarePlanController.syncGoalToMedplum,
);

export default router;