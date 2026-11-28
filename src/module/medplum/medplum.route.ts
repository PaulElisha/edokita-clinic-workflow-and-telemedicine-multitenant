/** @format */

import { validate } from "@middleware/validate.ts";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import MedplumController from "@module/medplum/medplum.controller.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

class MedplumRouter {
 router: Router;

 constructor() {
  this.router = Router();
  this.initializeRoutes();
 }

 initializeRoutes() {
  this.router.get(
   "/ping",
   authenticate,
   validate(authUserSchema, "user"),
   withMedplum,
   MedplumController.ping,
  );
 }
}

const medplumRouter = new MedplumRouter().router;
export default medplumRouter;
