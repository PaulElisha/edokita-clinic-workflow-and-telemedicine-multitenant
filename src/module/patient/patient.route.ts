/** @format */
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import { validate } from "@middleware/validate.ts";
import PatientController from "@module/patient/patient.controller.ts";
import {
 patientBodySchema,
 patientListQuerySchema,
} from "@module/patient/patient.service.ts";
import { idParamSchema } from "@shared/schemas/params.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

class PatientRouter {
 router: Router;

 constructor() {
  this.router = Router();
  this.initializeRoutes();
 }

 initializeRoutes() {
  this.router.get(
   "/",
   authenticate,
   validate(authUserSchema, "user"),
   withMedplum,
   roleGuard("admin"),
   validate(patientListQuerySchema, "query"),
   PatientController.index,
  );
  this.router.get(
   "/:id",
   authenticate,
   validate(authUserSchema, "user"),
   withMedplum,
   roleGuard("admin", "doctor"),
   validate(idParamSchema, "params"),
   PatientController.show,
  );
  this.router.post(
   "/",
   authenticate,
   validate(authUserSchema, "user"),
   withMedplum,
   roleGuard("admin"),
   validate(patientBodySchema),
   PatientController.create,
  );
  this.router.put(
   "/:id",
   authenticate,
   validate(authUserSchema, "user"),
   withMedplum,
   roleGuard("admin", "patient"),
   validate(idParamSchema, "params"),
   validate(patientBodySchema),
   PatientController.update,
  );
 }
}

const patientRouter = new PatientRouter().router;
export default patientRouter;
