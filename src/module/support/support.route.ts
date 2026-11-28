/** @format */

import { Router } from "express";
import { validate } from "@shared/middleware/validate.ts";
import { roleGuard } from "@shared/middleware/role-guard.ts";
import { authenticate } from "@shared/middleware/authenticate.ts";
import * as SupportController from "@module/support/support.controller.ts";
import {
  createTicketSchema,
  updateTicketSchema,
  addMessageSchema,
  listTicketsQuerySchema,
  createCategorySchema,
  updateCategorySchema,
  tawkConfigSchema,
  tawkWebhookSchema,
} from "@module/support/support.controller.ts";

const router = Router();

// Public webhook (no auth)
router.post(
  "/tawk/webhook",
  validate(tawkWebhookSchema, "body"),
  SupportController.tawkWebhook,
);

// Protected routes
router.use(authenticate);

// User ticket endpoints
router.post(
  "/tickets",
  validate(createTicketSchema, "body"),
  SupportController.createTicket,
);

router.get(
  "/tickets",
  validate(listTicketsQuerySchema, "query"),
  SupportController.listTickets,
);

router.get(
  "/tickets/:id",
  SupportController.getTicket,
);

router.patch(
  "/tickets/:id",
  validate(updateTicketSchema, "body"),
  SupportController.updateTicket,
);

router.post(
  "/tickets/:id/assign",
  roleGuard("admin", "clinic_manager"),
  SupportController.assignTicket,
);

router.post(
  "/tickets/:id/messages",
  validate(addMessageSchema, "body"),
  SupportController.addMessage,
);

router.get(
  "/tickets/:id/messages",
  SupportController.getMessages,
);

// Category management (admin only)
router.post(
  "/categories",
  roleGuard("admin"),
  validate(createCategorySchema, "body"),
  SupportController.createCategory,
);

router.get(
  "/categories",
  SupportController.listCategories,
);

router.patch(
  "/categories/:id",
  roleGuard("admin"),
  validate(updateCategorySchema, "body"),
  SupportController.updateCategory,
);

router.delete(
  "/categories/:id",
  roleGuard("admin"),
  SupportController.deleteCategory,
);

// Tawk.to config (admin only)
router.get(
  "/tawk/config",
  roleGuard("admin"),
  SupportController.getTawkConfig,
);

router.post(
  "/tawk/config",
  roleGuard("admin"),
  validate(tawkConfigSchema, "body"),
  SupportController.upsertTawkConfig,
);

export default router;