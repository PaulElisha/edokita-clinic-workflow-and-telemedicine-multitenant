/** @format */
import { validate } from "@middleware/validate.ts";
import { authenticate, withMedplum } from "@middleware/authenticate.ts";
import roleGuard from "@middleware/role-guard.ts";
import {
  listLabOrders,
  getLabOrder,
  createLabOrder,
  listDiagnosticReports,
  getDiagnosticReport,
  createDiagnosticReport,
  listSpecimens,
  getSpecimen,
  createSpecimen,
  getPatientLabOrders,
  getPatientDiagnosticReports,
} from "@module/lab-admin/lab-admin.controller.ts";
import {
  labOrderBodySchema,
  diagnosticReportBodySchema,
  specimenBodySchema,
  labAdminListQuerySchema,
} from "@module/lab-admin/lab-admin.service.ts";
import { authUserSchema } from "@module/user/helper.ts";
import { Router } from "express";

const router = Router();

router.use(authenticate, validate(authUserSchema, "user"), withMedplum);

// Lab Admin role operations
router.use(roleGuard("lab_admin"));

router.get("/lab-orders", validate(labAdminListQuerySchema, "query"), listLabOrders);
router.get("/lab-orders/:id", getLabOrder);
router.post("/lab-orders", validate(labOrderBodySchema), createLabOrder);

router.get("/diagnostic-reports", validate(labAdminListQuerySchema, "query"), listDiagnosticReports);
router.get("/diagnostic-reports/:id", getDiagnosticReport);
router.post("/diagnostic-reports", validate(diagnosticReportBodySchema), createDiagnosticReport);

router.get("/specimens", validate(labAdminListQuerySchema, "query"), listSpecimens);
router.get("/specimens/:id", getSpecimen);
router.post("/specimens", validate(specimenBodySchema), createSpecimen);

router.get("/patients/:patientId/lab-orders", getPatientLabOrders);
router.get("/patients/:patientId/diagnostic-reports", getPatientDiagnosticReports);

export default router;