/** @format */

import { db } from "@db/db.ts";
import { notifications } from "@db/schema/messaging.ts";
import { users } from "@db/schema/user.ts";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

type NotificationRow = typeof notifications.$inferSelect;

export type NotificationType =
  | "appointment_created"
  | "appointment_confirmed"
  | "appointment_cancelled"
  | "appointment_reminder"
  | "prescription_created"
  | "lab_result_ready"
  | "payment_received"
  | "payment_failed"
  | "refund_processed"
  | "subscription_expiring"
  | "queue_token_called"
  | "queue_token_served"
  | "system_announcement"
  | "chat_message";

export interface NotificationPayload {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  sendEmail?: boolean;
  sendPush?: boolean;
}

export interface EmailConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: {
    user: string;
    pass: string;
  };
  from: string;
}

export interface PushConfig {
  vapidPublicKey: string;
  vapidPrivateKey: string;
  vapidSubject: string;
}

class NotificationService {
  private emailConfig: EmailConfig | null = null;
  private pushConfig: PushConfig | null = null;

  configureEmail(config: EmailConfig) {
    this.emailConfig = config;
  }

  configurePush(config: PushConfig) {
    this.pushConfig = config;
  }

  async createNotification(
    payload: NotificationPayload,
  ): Promise<Result<NotificationRow>> {
    try {
      const [row] = await db
        .insert(notifications)
        .values({
          userId: payload.userId,
          type: payload.type,
          title: payload.title,
          body: payload.body ?? null,
          data: payload.data ?? null,
        })
        .returning();
      if (!row) return [null, APIError.internalServer("Failed to create notification")];

      // Send email if requested
      if (payload.sendEmail && this.emailConfig) {
        await this.sendEmail(payload.userId, payload.title, payload.body ?? "", payload.data);
      }

      // Send push if requested
      if (payload.sendPush && this.pushConfig) {
        await this.sendPush(payload.userId, payload.title, payload.body ?? "", payload.data);
      }

      return [row, null];
    } catch (e) {
      return [null, asError(e, "createNotification")];
    }
  }

  async createBulkNotifications(
    payloads: NotificationPayload[],
  ): Promise<Result<NotificationRow[]>> {
    try {
      const rows = await db
        .insert(notifications)
        .values(
          payloads.map((p) => ({
            userId: p.userId,
            type: p.type,
            title: p.title,
            body: p.body ?? null,
            data: p.data ?? null,
          })),
        )
        .returning();
      return [rows, null];
    } catch (e) {
      return [null, asError(e, "createBulkNotifications")];
    }
  }

  async list(
    userId: string,
    query: { unread?: boolean; limit?: number; offset?: number },
  ): Promise<Result<{ total: number; items: NotificationRow[] }>> {
    try {
      const where = query.unread
        ? and(eq(notifications.userId, userId), isNull(notifications.readAt))
        : eq(notifications.userId, userId);

      const [items, countResult] = await Promise.all([
        db
          .select()
          .from(notifications)
          .where(where)
          .orderBy(desc(notifications.createdAt))
          .limit(query.limit ?? 50)
          .offset(query.offset ?? 0),
        db
          .select({ count: sql<number>`count(*)` })
          .from(notifications)
          .where(where),
      ]);

      return [{ total: countResult[0]?.count ?? 0, items }, null];
    } catch (e) {
      return [null, asError(e, "list")];
    }
  }

  async markRead(userId: string, id: string): Promise<Result<{ success: true }>> {
    try {
      const [row] = await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
        .returning({ id: notifications.id });
      if (!row) return [null, APIError.notFound("Notification not found")];
      return [{ success: true }, null];
    } catch (e) {
      return [null, asError(e, "markRead")];
    }
  }

  async markAllRead(userId: string): Promise<Result<{ success: true }>> {
    try {
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
      return [{ success: true }, null];
    } catch (e) {
      return [null, asError(e, "markAllRead")];
    }
  }

  async getUnreadCount(userId: string): Promise<Result<number>> {
    try {
      const [result] = await db
        .select({ count: sql<number>`count(*)` })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
      return [result?.count ?? 0, null];
    } catch (e) {
      return [null, asError(e, "getUnreadCount")];
    }
  }

  async deleteNotification(userId: string, id: string): Promise<Result<void>> {
    try {
      await db
        .delete(notifications)
        .where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteNotification")];
    }
  }

  // Convenience methods for common notification types
  async notifyAppointmentCreated(
    userId: string,
    appointmentId: string,
    date: string,
    doctorName: string,
  ): Promise<Result<NotificationRow>> {
    return this.createNotification({
      userId,
      type: "appointment_created",
      title: "Appointment Booked",
      body: `Your appointment with Dr. ${doctorName} is scheduled for ${date}.`,
      data: { appointmentId },
      sendEmail: true,
      sendPush: true,
    });
  }

  async notifyAppointmentCancelled(
    userId: string,
    appointmentId: string,
    date: string,
    reason?: string,
  ): Promise<Result<NotificationRow>> {
    return this.createNotification({
      userId,
      type: "appointment_cancelled",
      title: "Appointment Cancelled",
      body: `Your appointment on ${date} has been cancelled.${reason ? ` Reason: ${reason}` : ""}`,
      data: { appointmentId, reason },
      sendEmail: true,
      sendPush: true,
    });
  }

  async notifyAppointmentReminder(
    userId: string,
    appointmentId: string,
    date: string,
    minutesUntil: number,
  ): Promise<Result<NotificationRow>> {
    return this.createNotification({
      userId,
      type: "appointment_reminder",
      title: "Appointment Reminder",
      body: `Your appointment starts in ${minutesUntil} minutes.`,
      data: { appointmentId, date },
      sendPush: true,
    });
  }

  async notifyLabResultReady(
    userId: string,
    orderId: string,
    testName: string,
  ): Promise<Result<NotificationRow>> {
    return this.createNotification({
      userId,
      type: "lab_result_ready",
      title: "Lab Result Ready",
      body: `Your ${testName} lab result is now available.`,
      data: { orderId },
      sendEmail: true,
      sendPush: true,
    });
  }

  async notifyPaymentReceived(
    userId: string,
    paymentId: string,
    amount: string,
    currency: string,
  ): Promise<Result<NotificationRow>> {
    return this.createNotification({
      userId,
      type: "payment_received",
      title: "Payment Received",
      body: `We've received your payment of ${currency} ${amount}.`,
      data: { paymentId, amount, currency },
      sendEmail: true,
    });
  }

  async notifyQueueTokenCalled(
    userId: string,
    tokenNumber: number,
    clinicName: string,
  ): Promise<Result<NotificationRow>> {
    return this.createNotification({
      userId,
      type: "queue_token_called",
      title: "Your Token is Called",
      body: `Token #${tokenNumber} is now being served at ${clinicName}.`,
      data: { tokenNumber },
      sendPush: true,
    });
  }

  // Email sending (placeholder - integrate with your email provider)
  private async sendEmail(
    userId: string,
    subject: string,
    body: string,
    data?: Record<string, unknown>,
  ): Promise<void> {
    if (!this.emailConfig) return;

    try {
      const [user] = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user?.email) return;

      // TODO: Integrate with nodemailer, sendgrid, or your email provider
      console.log(`[EMAIL] To: ${user.email}, Subject: ${subject}, Body: ${body}`);
    } catch {
      // Silently fail email sending
    }
  }

  // Push notification sending (placeholder - integrate with web-push)
  private async sendPush(
    userId: string,
    title: string,
    body: string,
    data?: Record<string, unknown>,
  ): Promise<void> {
    if (!this.pushConfig) return;

    try {
      // TODO: Get user's push subscription from database
      // Integrate with web-push library
      console.log(`[PUSH] To user: ${userId}, Title: ${title}, Body: ${body}`);
    } catch {
      // Silently fail push sending
    }
  }
}

export const notificationService = new NotificationService();
export default notificationService;

export const notificationQuerySchema = z.object({
  type: z.string().optional(),
  read: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});