/** @format */

import type { Response } from "express";
import { z } from "zod";
import asyncHandler from "@shared/util/async-handler.ts";
import { SupportService } from "@module/support/support.service.ts";
import type { MedplumRequest } from "@shared/http.ts";
import * as APIError from "@error/APIError.ts";

export const createTicketSchema = z.object({
  subject: z.string().min(1).max(200),
  description: z.string().min(1),
  category: z.enum(["technical", "billing", "medical", "general", "feature_request"]),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const updateTicketSchema = z.object({
  status: z.enum(["open", "in_progress", "waiting_customer", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  assignedTo: z.string().uuid().optional(),
  tags: z.array(z.string()).optional(),
});

export const addMessageSchema = z.object({
  body: z.string().min(1),
  isInternal: z.boolean().default(false),
  attachments: z.array(z.object({
    url: z.string().url(),
    name: z.string(),
    type: z.string(),
    size: z.number().int().positive(),
  })).optional(),
});

export const listTicketsQuerySchema = z.object({
  status: z.string().optional(),
  category: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const createCategorySchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100),
  description: z.string().optional(),
  icon: z.string().optional(),
  color: z.string().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const updateCategorySchema = createCategorySchema.partial();

export const tawkConfigSchema = z.object({
  propertyId: z.string().min(1),
  widgetId: z.string().min(1),
  isEnabled: z.boolean().default(true),
  departments: z.array(z.object({
    id: z.string(),
    name: z.string(),
    agents: z.array(z.string()).optional(),
  })).optional(),
  settings: z.record(z.unknown()).optional(),
});

export const tawkWebhookSchema = z.object({
  event: z.string(),
  payload: z.record(z.unknown()),
});

export const createTicket = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createTicketSchema>>, res: Response) => {
    const userId = req.user.id;
    const [ticket, err] = await SupportService.createTicket({ ...req.body, userId });
    if (err) throw err;
    res.status(201).json({ success: true, data: ticket });
  },
);

export const getTicket = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [ticket, err] = await SupportService.getTicket(req.params.id);
    if (err) throw err;
    if (!ticket) throw APIError.notFound("Ticket not found");
    // Check authorization
    if (ticket.userId !== req.user.id && req.user.accountType !== "staff") {
      throw APIError.forbidden("Not authorized to view this ticket");
    }
    res.json({ success: true, data: ticket });
  },
);

export const listTickets = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, z.infer<typeof listTicketsQuerySchema>>, res: Response) => {
    const { status, category, limit, offset } = req.query;
    const userId = req.user.accountType === "staff" ? undefined : req.user.id;
    const [result, err] = await SupportService.listTickets(userId, status, undefined, category, limit, offset);
    if (err) throw err;
    res.json({ success: true, data: result });
  },
);

export const updateTicket = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateTicketSchema>>, res: Response) => {
    const [ticket, err] = await SupportService.updateTicket(req.params.id, req.body);
    if (err) throw err;
    // Check authorization
    if (ticket.userId !== req.user.id && req.user.accountType !== "staff") {
      throw APIError.forbidden("Not authorized to update this ticket");
    }
    res.json({ success: true, data: ticket });
  },
);

export const assignTicket = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, { assignedTo: string }>, res: Response) => {
    const { assignedTo } = req.body;
    const [ticket, err] = await SupportService.assignTicket(req.params.id, assignedTo);
    if (err) throw err;
    res.json({ success: true, data: ticket });
  },
);

export const addMessage = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof addMessageSchema>>, res: Response) => {
    const ticketId = req.params.id;
    const senderType = req.user.accountType === "staff" ? "agent" : "user";
    const [message, err] = await SupportService.addMessage({
      ticketId,
      senderId: req.user.id,
      senderType,
      body: req.body.body,
      isInternal: req.body.isInternal,
      attachments: req.body.attachments,
    });
    if (err) throw err;
    res.status(201).json({ success: true, data: message });
  },
);

export const getMessages = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const { limit, offset } = req.query;
    const [messages, err] = await SupportService.getMessages(req.params.id, limit ? parseInt(limit as string) : 50, offset ? parseInt(offset as string) : 0);
    if (err) throw err;
    res.json({ success: true, data: messages });
  },
);

export const createCategory = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof createCategorySchema>>, res: Response) => {
    const [category, err] = await SupportService.createCategory(req.body);
    if (err) throw err;
    res.status(201).json({ success: true, data: category });
  },
);

export const listCategories = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, unknown, { activeOnly?: string }>, res: Response) => {
    const { activeOnly } = req.query;
    const [categories, err] = await SupportService.listCategories(activeOnly !== "false");
    if (err) throw err;
    res.json({ success: true, data: categories });
  },
);

export const updateCategory = asyncHandler(
  async (req: MedplumRequest<{ id: string }, unknown, z.infer<typeof updateCategorySchema>>, res: Response) => {
    const [category, err] = await SupportService.updateCategory(req.params.id, req.body);
    if (err) throw err;
    res.json({ success: true, data: category });
  },
);

export const deleteCategory = asyncHandler(
  async (req: MedplumRequest<{ id: string }>, res: Response) => {
    const [, err] = await SupportService.deleteCategory(req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export const getTawkConfig = asyncHandler(
  async (req: MedplumRequest, res: Response) => {
    const [config, err] = await SupportService.getTawkConfig();
    if (err) throw err;
    res.json({ success: true, data: config });
  },
);

export const upsertTawkConfig = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof tawkConfigSchema>>, res: Response) => {
    const [config, err] = await SupportService.upsertTawkConfig(req.body);
    if (err) throw err;
    res.json({ success: true, data: config });
  },
);

export const tawkWebhook = asyncHandler(
  async (req: MedplumRequest<unknown, unknown, z.infer<typeof tawkWebhookSchema>>, res: Response) => {
    const { event, payload } = req.body;
    const [, err] = await SupportService.handleTawkWebhook(event, payload);
    if (err) throw err;
    res.json({ success: true, data: null });
  },
);

export default {
  createTicket,
  getTicket,
  listTickets,
  updateTicket,
  assignTicket,
  addMessage,
  getMessages,
  createCategory,
  listCategories,
  updateCategory,
  deleteCategory,
  getTawkConfig,
  upsertTawkConfig,
  tawkWebhook,
};