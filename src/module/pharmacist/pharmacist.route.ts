/** @format */
import { validate } from "@middleware/validate.ts";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import {
  listMedicationRequests,
  getMedicationRequest,
  createMedicationRequest,
  listMedicationDispenses,
  getMedicationDispense,
  createMedicationDispense,
  listTasks,
  getTask,
  createTask,
  completeTask,
  getPatientMedicationRequests,
  getPatientMedicationDispenses,
} from "@module/pharmacist/pharmacist.controller.ts";
import {
  medicationRequestBodySchema,
  medicationDispenseBodySchema,
  taskBodySchema,
  pharmacistListQuerySchema,
} from "@module/pharmacist/pharmacist.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

const router = Router();

router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

// Pharmacist role operations
router.use(roleGuard("pharmacist"));

router.get("/medication-requests", validate(pharmacistListQuerySchema, "query"), listMedicationRequests);
router.get("/medication-requests/:id", getMedicationRequest);
router.post("/medication-requests", validate(medicationRequestBodySchema), createMedicationRequest);

router.get("/medication-dispenses", validate(pharmacistListQuerySchema, "query"), listMedicationDispenses);
router.get("/medication-dispenses/:id", getMedicationDispense);
router.post("/medication-dispenses", validate(medicationDispenseBodySchema), createMedicationDispense);

router.get("/tasks", validate(pharmacistListQuerySchema, "query"), listTasks);
router.get("/tasks/:id", getTask);
router.post("/tasks", validate(taskBodySchema), createTask);
router.post("/tasks/:id/complete", completeTask);

router.get("/patients/:patientId/medication-requests", getPatientMedicationRequests);
router.get("/patients/:patientId/medication-dispenses", getPatientMedicationDispenses);

export default router;