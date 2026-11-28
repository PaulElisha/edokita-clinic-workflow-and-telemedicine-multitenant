/** @format */
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import { validate } from "@middleware/validate.ts";
import ScheduleController from "@module/schedule/schedule.controller.ts";
import {
 practitionerParamSchema,
 scheduleBodySchema,
} from "@module/schedule/schedule.service.ts";
import {
 availabilityQuerySchema,
 bookingBodySchema,
} from "@module/schedule/medplum-scheduling.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

class ScheduleRouter {
 router: Router;

 constructor() {
  this.router = Router();
  this.initializeRoutes();
 }

 initializeRoutes() {
  this.router.use(
   authenticate,
   validate(authUserSchema, "user"),
   withMedplum,
  );

  this.router.get(
   "/:practitionerId/availability",
   roleGuard("admin", "doctor", "patient"),
   validate(practitionerParamSchema, "params"),
   validate(availabilityQuerySchema, "query"),
   ScheduleController.availability,
  );
  this.router.post(
   "/:practitionerId/book",
   roleGuard("admin", "doctor", "patient"),
   validate(practitionerParamSchema, "params"),
   validate(bookingBodySchema),
   ScheduleController.book,
  );
  this.router.get(
   "/:practitionerId",
   roleGuard("admin", "doctor", "patient"),
   validate(practitionerParamSchema, "params"),
   ScheduleController.list,
  );
  this.router.put(
   "/:practitionerId",
   roleGuard("admin", "doctor"),
   validate(practitionerParamSchema, "params"),
   validate(scheduleBodySchema),
   ScheduleController.updateSchedule,
  );
 }
}

const scheduleRouter = new ScheduleRouter().router;
export default scheduleRouter;
