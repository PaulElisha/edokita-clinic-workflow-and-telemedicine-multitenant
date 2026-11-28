/** @format */
import { validate } from "@middleware/validate.ts";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import {
 listVitals,
 getVitals,
 createVitals,
 updateVitals,
 getPatientVitals,
} from "@module/nurse/nurse.controller.ts";
import {
 vitalsBodySchema,
 nurseListQuerySchema,
} from "@module/nurse/nurse.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

const router = Router();

router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

// Nurse role operations
router.use(roleGuard("nurse"));

router.get("/vitals", validate(nurseListQuerySchema, "query"), listVitals);
router.get("/vitals/:id", getVitals);
router.post("/vitals", validate(vitalsBodySchema), createVitals);
router.patch("/vitals/:id", validate(vitalsBodySchema), updateVitals);
router.get("/patients/:patientId/vitals", getPatientVitals);

export default router;
