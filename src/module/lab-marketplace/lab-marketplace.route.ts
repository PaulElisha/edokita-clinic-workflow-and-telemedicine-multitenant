/** @format */

import { Router } from "express";
import { validate } from "@shared/middleware/validate.ts";
import { roleGuard } from "@shared/middleware/role-guard.ts";
import { authenticate } from "@shared/middleware/authenticate.ts";
import * as LabMarketplaceController from "@module/lab-marketplace/lab-marketplace.controller.ts";
import {
  createLabTestSchema,
  updateLabTestSchema,
  createLabPackageSchema,
  updateLabPackageSchema,
  createLabOrderSchema,
  updateOrderStatusSchema,
  createLabResultSchema,
  updateLabResultSchema,
  verifyLabResultSchema,
  createTimeSlotSchema,
  getAvailableSlotsSchema,
} from "@module/lab-marketplace/lab-marketplace.controller.ts";

const router = Router();

router.use(authenticate);

// Lab Tests
router.post(
  "/clinics/:clinicId/lab-tests",
  roleGuard("clinic_manager", "lab_admin"),
  validate(createLabTestSchema, "body"),
  LabMarketplaceController.createLabTest,
);

router.get(
  "/clinics/:clinicId/lab-tests",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse", "patient"),
  LabMarketplaceController.listLabTests,
);

router.get(
  "/lab-tests/:id",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse", "patient"),
  LabMarketplaceController.getLabTest,
);

router.patch(
  "/lab-tests/:id",
  roleGuard("clinic_manager", "lab_admin"),
  validate(updateLabTestSchema, "body"),
  LabMarketplaceController.updateLabTest,
);

router.delete(
  "/lab-tests/:id",
  roleGuard("clinic_manager", "lab_admin"),
  LabMarketplaceController.deleteLabTest,
);

// Lab Packages
router.post(
  "/clinics/:clinicId/lab-packages",
  roleGuard("clinic_manager", "lab_admin"),
  validate(createLabPackageSchema, "body"),
  LabMarketplaceController.createLabPackage,
);

router.get(
  "/clinics/:clinicId/lab-packages",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse", "patient"),
  LabMarketplaceController.listLabPackages,
);

router.get(
  "/lab-packages/:id",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse", "patient"),
  LabMarketplaceController.getLabPackage,
);

router.patch(
  "/lab-packages/:id",
  roleGuard("clinic_manager", "lab_admin"),
  validate(updateLabPackageSchema, "body"),
  LabMarketplaceController.updateLabPackage,
);

router.delete(
  "/lab-packages/:id",
  roleGuard("clinic_manager", "lab_admin"),
  LabMarketplaceController.deleteLabPackage,
);

// Lab Orders
router.post(
  "/clinics/:clinicId/lab-orders",
  roleGuard("doctor", "clinic_manager", "patient"),
  validate(createLabOrderSchema, "body"),
  LabMarketplaceController.createLabOrder,
);

router.get(
  "/clinics/:clinicId/lab-orders",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse", "patient"),
  LabMarketplaceController.listLabOrders,
);

router.get(
  "/lab-orders/:id",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse", "patient"),
  LabMarketplaceController.getLabOrder,
);

router.patch(
  "/lab-orders/:id/status",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse"),
  validate(updateOrderStatusSchema, "body"),
  LabMarketplaceController.updateLabOrderStatus,
);

router.post(
  "/lab-orders/:id/assign-collector",
  roleGuard("clinic_manager", "lab_admin"),
  LabMarketplaceController.assignCollector,
);

// Lab Results
router.post(
  "/lab-results",
  roleGuard("lab_admin", "clinic_manager"),
  validate(createLabResultSchema, "body"),
  LabMarketplaceController.createLabResult,
);

router.get(
  "/lab-results/:id",
  roleGuard("lab_admin", "clinic_manager", "doctor", "nurse", "patient"),
  LabMarketplaceController.getLabResult,
);

router.get(
  "/lab-orders/:orderId/lab-results",
  roleGuard("lab_admin", "clinic_manager", "doctor", "nurse", "patient"),
  LabMarketplaceController.listLabResults,
);

router.patch(
  "/lab-results/:id",
  roleGuard("lab_admin", "clinic_manager"),
  validate(updateLabResultSchema, "body"),
  LabMarketplaceController.updateLabResult,
);

router.post(
  "/lab-results/:id/verify",
  roleGuard("lab_admin", "clinic_manager"),
  validate(verifyLabResultSchema, "body"),
  LabMarketplaceController.verifyLabResult,
);

// Lab Time Slots
router.post(
  "/clinics/:clinicId/lab-time-slots",
  roleGuard("clinic_manager", "lab_admin"),
  validate(createTimeSlotSchema, "body"),
  LabMarketplaceController.createTimeSlot,
);

router.get(
  "/clinics/:clinicId/lab-time-slots",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse", "patient"),
  LabMarketplaceController.listTimeSlots,
);

router.get(
  "/clinics/:clinicId/lab-available-slots",
  roleGuard("clinic_manager", "lab_admin", "doctor", "nurse", "patient"),
  validate(getAvailableSlotsSchema, "query"),
  LabMarketplaceController.getAvailableSlots,
);

export default router;