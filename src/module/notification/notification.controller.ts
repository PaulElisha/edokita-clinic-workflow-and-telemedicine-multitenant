/** @format */

import asyncHandler from "@shared/util/async-handler.ts";
import type { IdParam } from "@shared/schemas/params.ts";
import type { MedplumRequest } from "@shared/http.ts";
import type { Response } from "express";
import { z } from "zod";
import { notificationService, type NotificationType } from "@module/notification/notification.service.ts";

export const notificationQuerySchema = z.object({
  unread: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().positive().max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export type NotificationQuery = z.infer<typeof notificationQuerySchema>;

export const createNotificationSchema = z.object({
  userId: z.string().uuid(),
  type: z.enum([
    "appointment_created",
    "appointment_confirmed",
    "appointment_cancelled",
    "appointment_reminder",
    "prescription_created",
    "lab_result_ready",
    "payment_received",
    "payment_failed",
    "refund_processed",
    "subscription_expiring",
    "queue_token_called",
    "queue_token_served",
    "system_announcement",
    "chat_message",
  ]),
  title: z.string().min(1),
  body: z.string().optional(),
  data: z.record(z.unknown()).optional(),
  sendEmail: z.boolean().default(false),
  sendPush: z.boolean().default(false),
});
export type CreateNotificationInput = z.infer<typeof createNotificationSchema>;

class NotificationController {
  list = asyncHandler(
    async (req: MedplumRequest<unknown, unknown, unknown, NotificationQuery>, res: Response) => {
      const userId = req.user.id;
      const { unread, limit, offset } = req.query;
      const [data, err] = await notificationService.list(userId, {
        unread: unread === "true",
        limit,
        offset,
      });
      if (err) throw err;
      res.json({ success: true, data });
    },
  );

  getUnreadCount = asyncHandler(
    async (req: MedplumRequest, res: Response) => {
      const userId = req.user.id;
      const [count, err] = await notificationService.getUnreadCount(userId);
      if (err) throw err;
      res.json({ success: true, data: { count } });
    },
  );

  markRead = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
    const userId = req.user.id;
    const [data, err] = await notificationService.markRead(userId, req.params.id);
    if (err) throw err;
    res.json({ success: true, data });
  });

  markAllRead = asyncHandler(async (req: MedplumRequest, res: Response) => {
    const userId = req.user.id;
    const [data, err] = await notificationService.markAllRead(userId);
    if (err) throw err;
    res.json({ success: true, data });
  });

  delete = asyncHandler(async (req: MedplumRequest<IdParam>, res: Response) => {
    const userId = req.user.id;
    const [, err] = await notificationService.deleteNotification(userId, req.params.id);
    if (err) throw err;
    res.json({ success: true, data: null });
  });

  // Admin/system endpoint to create notifications
  create = asyncHandler(
    async (req: MedplumRequest<unknown, unknown, CreateNotificationInput>, res: Response) => {
      const [data, err] = await notificationService.createNotification(req.body);
      if (err) throw err;
      res.status(201).json({ success: true, data });
    },
  );

  // Convenience endpoints for common notification types
  sendAppointmentCreated = asyncHandler(
    async (req: MedplumRequest<unknown, unknown, { userId: string; appointmentId: string; date: string; doctorName: string }>, res: Response) => {
      const { userId, appointmentId, date, doctorName } = req.body;
      const [data, err] = await notificationService.notifyAppointmentCreated(userId, appointmentId, date, doctorName);
      if (err) throw err;
      res.json({ success: true, data });
    },
  );

  sendAppointmentCancelled = asyncHandler(
    async (req: MedplumRequest<unknown, unknown, { userId: string; appointmentId: string; date: string; reason?: string }>, res: Response) => {
      const { userId, appointmentId, date, reason } = req.body;
      const [data, err] = await notificationService.notifyAppointmentCancelled(userId, appointmentId, date, reason);
      if (err) throw err;
      res.json({ success: true, data });
    },
  );

  sendLabResultReady = asyncHandler(
    async (req: MedplumRequest<unknown, unknown, { userId: string; orderId: string; testName: string }>, res: Response) => {
      const { userId, orderId, testName } = req.body;
      const [data, err] = await notificationService.notifyLabResultReady(userId, orderId, testName);
      if (err) throw err;
      res.json({ success: true, data });
    },
  );

  sendPaymentReceived = asyncHandler(
    async (req: MedplumRequest<unknown, unknown, { userId: string; paymentId: string; amount: string; currency: string }>, res: Response) => {
      const { userId, paymentId, amount, currency } = req.body;
      const [data, err] = await notificationService.notifyPaymentReceived(userId, paymentId, amount, currency);
      if (err) throw err;
      res.json({ success: true, data });
    },
  );

  sendQueueTokenCalled = asyncHandler(
    async (req: MedplumRequest<unknown, unknown, { userId: string; tokenNumber: number; clinicName: string }>, res: Response) => {
      const { userId, tokenNumber, clinicName } = req.body;
      const [data, err] = await notificationService.notifyQueueTokenCalled(userId, tokenNumber, clinicName);
      if (err) throw err;
      res.json({ success: true, data });
    },
  );
}

export default new NotificationController();