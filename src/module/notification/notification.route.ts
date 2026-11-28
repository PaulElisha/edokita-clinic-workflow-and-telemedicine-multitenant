/** @format */

import { Router } from "express";
import { authenticate } from "@shared/middleware/authenticate.ts";
import { validate } from "@shared/middleware/validate.ts";
import { roleGuard } from "@shared/middleware/role-guard.ts";
import NotificationController from "@module/notification/notification.controller.ts";
import {
  notificationQuerySchema,
  createNotificationSchema,
} from "@module/notification/notification.controller.ts";
import { idParamSchema } from "@shared/schemas/params.ts";

const router = Router();

router.use(authenticate);

// User notification endpoints
router.get(
  "/",
  validate(notificationQuerySchema, "query"),
  NotificationController.list,
);

router.get(
  "/unread-count",
  NotificationController.getUnreadCount,
);

router.post(
  "/read-all",
  NotificationController.markAllRead,
);

router.post(
  "/:id/read",
  validate(idParamSchema, "params"),
  NotificationController.markRead,
);

router.delete(
  "/:id",
  validate(idParamSchema, "params"),
  NotificationController.delete,
);

// Admin/system endpoints
router.post(
  "/",
  roleGuard("admin", "clinic_manager"),
  validate(createNotificationSchema, "body"),
  NotificationController.create,
);

// Convenience endpoints
router.post(
  "/appointment-created",
  roleGuard("admin", "clinic_manager", "receptionist"),
  NotificationController.sendAppointmentCreated,
);

router.post(
  "/appointment-cancelled",
  roleGuard("admin", "clinic_manager", "receptionist"),
  NotificationController.sendAppointmentCancelled,
);

router.post(
  "/lab-result-ready",
  roleGuard("admin", "clinic_manager", "lab_admin"),
  NotificationController.sendLabResultReady,
);

router.post(
  "/payment-received",
  roleGuard("admin", "clinic_manager"),
  NotificationController.sendPaymentReceived,
);

router.post(
  "/queue-token-called",
  roleGuard("admin", "clinic_manager", "receptionist"),
  NotificationController.sendQueueTokenCalled,
);

export default router;