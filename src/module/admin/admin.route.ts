/** @format */
import { validate } from "@middleware/validate.ts";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import AdminController from "@module/admin/admin.controller.ts";
import { clinicBodySchema, createClinicSchema, inviteClinicAdminSchema } from "@module/admin/admin.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

class AdminRouter {
  router: Router;

  constructor() {
    this.router = Router();
    this.initializeRoutes();
  }

  initializeRoutes() {
    this.router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

    this.router.get("/stats", roleGuard("admin"), AdminController.stats);
    this.router.get("/users", roleGuard("admin"), AdminController.users);
    this.router.get(
      "/facilities",
      roleGuard("admin"),
      AdminController.facilities,
    );
    this.router.get("/clinics", roleGuard("admin"), AdminController.clinics);
    this.router.post(
      "/clinics",
      roleGuard("admin"),
      validate(clinicBodySchema),
      AdminController.upsertClinic,
    );
    this.router.post(
      "/clinics/create",
      roleGuard("admin"),
      validate(createClinicSchema),
      AdminController.createClinic,
    );
    this.router.get(
      "/platform/stats",
      roleGuard("admin"),
      AdminController.platformStats,
    );
    this.router.post(
      "/clinics/:clinicId/admin/invite",
      roleGuard("admin"),
      validate(inviteClinicAdminSchema),
      AdminController.inviteClinicAdmin,
    );
  }
}

const adminRouter = new AdminRouter().router;
export default adminRouter;
