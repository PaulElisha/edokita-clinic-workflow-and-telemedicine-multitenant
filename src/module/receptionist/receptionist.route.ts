/** @format */
import { validate } from "@middleware/validate.ts";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import {
 listAppointments,
 getAppointment,
 createAppointment,
 updateAppointment,
 cancelAppointment,
 registerPatient,
 checkInPatient,
 getPatientAppointments,
} from "@module/receptionist/receptionist.controller.ts";
import {
 appointmentBodySchema,
 patientRegistrationSchema,
 receptionistListQuerySchema,
} from "@module/receptionist/receptionist.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

const router = Router();

router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

// Receptionist role operations
router.use(roleGuard("receptionist"));

router.get(
 "/appointments",
 validate(receptionistListQuerySchema, "query"),
 listAppointments,
);
router.get("/appointments/:id", getAppointment);
router.post(
 "/appointments",
 validate(appointmentBodySchema),
 createAppointment,
);
router.patch(
 "/appointments/:id",
 validate(appointmentBodySchema),
 updateAppointment,
);
router.post("/appointments/:id/cancel", cancelAppointment);
router.post("/patients", validate(patientRegistrationSchema), registerPatient);
router.post("/appointments/:appointmentId/check-in", checkInPatient);
router.get("/patients/:patientId/appointments", getPatientAppointments);

export default router;
