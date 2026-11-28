/** @format */
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import { validate } from "@middleware/validate.ts";
import LabController from "@module/lab/lab.controller.ts";
import {
 labOrderBodySchema,
 labOrderListQuerySchema,
 labResultBodySchema,
 labResultListQuerySchema,
 labResultParamSchema,
} from "@module/lab/lab.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

class LabRouter {
 router: Router;

 constructor() {
  this.router = Router();
  this.initializeRoutes();
 }

 initializeRoutes() {
  this.router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

  this.router.get(
   "/orders",
   roleGuard("admin", "doctor", "lab", "patient"),
   validate(labOrderListQuerySchema, "query"),
   LabController.listOrders,
  );
  this.router.post(
   "/orders",
   roleGuard("admin", "doctor"),
   validate(labOrderBodySchema),
   LabController.createOrder,
  );
  this.router.get(
   "/results",
   roleGuard("admin", "doctor", "lab", "patient"),
   validate(labResultListQuerySchema, "query"),
   LabController.listResults,
  );
  this.router.get(
   "/results/:resultId",
   roleGuard("admin", "doctor", "lab", "patient"),
   validate(labResultParamSchema, "params"),
   LabController.getResult,
  );
  this.router.post(
   "/results",
   roleGuard("admin", "lab"),
   validate(labResultBodySchema),
   LabController.createResult,
  );
  this.router.post(
   "/results/:resultId/review",
   roleGuard("admin", "doctor"),
   validate(labResultParamSchema, "params"),
   LabController.reviewResult,
  );
 }
}

const labRouter = new LabRouter().router;
export default labRouter;
