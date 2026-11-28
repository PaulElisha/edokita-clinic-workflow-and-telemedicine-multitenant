/** @format */

import { Router } from "express";
import { validate } from "@shared/middleware/validate.ts";
import { roleGuard } from "@shared/middleware/role-guard.ts";
import { authenticate } from "@shared/middleware/authenticate.ts";
import * as QueueController from "@module/queue/queue.controller.ts";
import {
  issueTokenSchema,
  callTokenSchema,
  serveTokenSchema,
  skipTokenSchema,
  reorderSchema,
} from "@module/queue/queue.controller.ts";

const router = Router();

router.use(authenticate);

router.post(
  "/clinics/:clinicId/queue/tokens",
  roleGuard("clinic_manager", "receptionist", "doctor", "nurse"),
  validate(issueTokenSchema, "body"),
  QueueController.issueToken,
);

router.get(
  "/clinics/:clinicId/queue",
  roleGuard("clinic_manager", "receptionist", "doctor", "nurse"),
  QueueController.getQueue,
);

router.get(
  "/clinics/:clinicId/queue/current",
  roleGuard("clinic_manager", "receptionist", "doctor", "nurse", "patient"),
  QueueController.getCurrentToken,
);

router.post(
  "/clinics/:clinicId/queue/call",
  roleGuard("clinic_manager", "receptionist", "doctor", "nurse"),
  validate(callTokenSchema, "body"),
  QueueController.callToken,
);

router.post(
  "/clinics/:clinicId/queue/serve",
  roleGuard("clinic_manager", "receptionist", "doctor", "nurse"),
  validate(serveTokenSchema, "body"),
  QueueController.serveToken,
);

router.post(
  "/clinics/:clinicId/queue/skip",
  roleGuard("clinic_manager", "receptionist", "doctor", "nurse"),
  validate(skipTokenSchema, "body"),
  QueueController.skipToken,
);

router.post(
  "/clinics/:clinicId/queue/reorder",
  roleGuard("clinic_manager", "receptionist"),
  validate(reorderSchema, "body"),
  QueueController.reorderQueue,
);

router.get(
  "/clinics/:clinicId/queue/my-position",
  roleGuard("patient"),
  QueueController.getMyPosition,
);

router.post(
  "/clinics/:clinicId/queue/clear-served",
  roleGuard("clinic_manager", "receptionist"),
  QueueController.clearServed,
);

export default router;