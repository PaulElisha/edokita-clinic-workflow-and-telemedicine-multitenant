/** @format */

import { Transactional } from "@db/transaction.ts";
import { db } from "@db/db.ts";
import {
  supportTickets,
  supportMessages,
  supportCategories,
  tawkConfig,
} from "@db/schema/support.ts";
import { users } from "@db/schema/user.ts";
import { eq, and, desc, sql, count } from "drizzle-orm";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import type {
  SupportTicket,
  NewSupportTicket,
  SupportMessage,
  NewSupportMessage,
  SupportCategory,
  NewSupportCategory,
  TawkConfig,
  NewTawkConfig,
} from "@db/schema/support.ts";

function toTicket(row: SupportTicket & { messageCount?: number; lastMessageAt?: Date }) {
  return {
    id: row.id,
    userId: row.userId,
    subject: row.subject,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    assignedTo: row.assignedTo,
    tawkConversationId: row.tawkConversationId,
    tags: row.tags,
    metadata: row.metadata,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    messageCount: row.messageCount,
    lastMessageAt: row.lastMessageAt?.toISOString() ?? null,
  };
}

function toMessage(row: SupportMessage) {
  return {
    id: row.id,
    ticketId: row.ticketId,
    senderId: row.senderId,
    senderType: row.senderType,
    body: row.body,
    isInternal: row.isInternal,
    attachments: row.attachments,
    createdAt: row.createdAt.toISOString(),
  };
}

function toCategory(row: SupportCategory) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    icon: row.icon,
    color: row.color,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTawkConfig(row: TawkConfig) {
  return {
    id: row.id,
    propertyId: row.propertyId,
    widgetId: row.widgetId,
    isEnabled: row.isEnabled,
    departments: row.departments,
    settings: row.settings,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class SupportService {
  // Tickets
  @Transactional()
  static async createTicket(
    data: Omit<NewSupportTicket, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toTicket>>> {
    try {
      const [row] = await db.insert(supportTickets).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create ticket")];
      return [toTicket(row), null];
    } catch (e) {
      return [null, asError(e, "createTicket")];
    }
  }

  static async getTicket(id: string): Promise<Result<ReturnType<typeof toTicket> | null>> {
    try {
      const [row] = await db
        .select({
          ...supportTickets,
          messageCount: count(supportMessages.id),
          lastMessageAt: sql<Date>`max(${supportMessages.createdAt})`,
        })
        .from(supportTickets)
        .leftJoin(supportMessages, eq(supportMessages.ticketId, supportTickets.id))
        .where(eq(supportTickets.id, id))
        .groupBy(supportTickets.id)
        .limit(1);
      return [row ? toTicket(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getTicket")];
    }
  }

  static async listTickets(
    userId?: string,
    status?: string,
    assignedTo?: string,
    category?: string,
    limit = 20,
    offset = 0,
  ): Promise<Result<{ total: number; items: ReturnType<typeof toTicket>[] }>> {
    try {
      const conditions = [];
      if (userId) conditions.push(eq(supportTickets.userId, userId));
      if (status) conditions.push(eq(supportTickets.status, status));
      if (assignedTo) conditions.push(eq(supportTickets.assignedTo, assignedTo));
      if (category) conditions.push(eq(supportTickets.category, category));

      const [items, countResult] = await Promise.all([
        db
          .select({
            ...supportTickets,
            messageCount: count(supportMessages.id),
            lastMessageAt: sql<Date>`max(${supportMessages.createdAt})`,
          })
          .from(supportTickets)
          .leftJoin(supportMessages, eq(supportMessages.ticketId, supportTickets.id))
          .where(conditions.length > 0 ? and(...conditions) : undefined)
          .groupBy(supportTickets.id)
          .orderBy(desc(supportTickets.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(supportTickets)
          .where(conditions.length > 0 ? and(...conditions) : undefined),
      ]);

      return [{ total: countResult[0]?.count ?? 0, items: items.map(toTicket) }, null];
    } catch (e) {
      return [null, asError(e, "listTickets")];
    }
  }

  @Transactional()
  static async updateTicket(
    id: string,
    data: Partial<NewSupportTicket>,
  ): Promise<Result<ReturnType<typeof toTicket>>> {
    try {
      const updateData = { ...data, updatedAt: new Date() };
      if (data.status === "resolved") updateData.resolvedAt = new Date();
      if (data.status === "closed") updateData.closedAt = new Date();

      const [row] = await db
        .update(supportTickets)
        .set(updateData)
        .where(eq(supportTickets.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Ticket not found")];

      // Get full ticket with message count
      return this.getTicket(id);
    } catch (e) {
      return [null, asError(e, "updateTicket")];
    }
  }

  static async assignTicket(
    id: string,
    assignedTo: string,
  ): Promise<Result<ReturnType<typeof toTicket>>> {
    return this.updateTicket(id, { assignedTo, status: "in_progress" });
  }

  static async addMessage(
    data: Omit<NewSupportMessage, "id" | "createdAt">,
  ): Promise<Result<ReturnType<typeof toMessage>>> {
    try {
      const [row] = await db.insert(supportMessages).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to add message")];

      // Update ticket status if needed
      const [ticket] = await db
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, data.ticketId))
        .limit(1);

      if (ticket && ticket.status === "open" && data.senderType === "agent") {
        await db
          .update(supportTickets)
          .set({ status: "in_progress", updatedAt: new Date() })
          .where(eq(supportTickets.id, data.ticketId));
      } else if (ticket && ticket.status === "waiting_customer" && data.senderType === "user") {
        await db
          .update(supportTickets)
          .set({ status: "in_progress", updatedAt: new Date() })
          .where(eq(supportTickets.id, data.ticketId));
      }

      return [toMessage(row), null];
    } catch (e) {
      return [null, asError(e, "addMessage")];
    }
  }

  static async getMessages(
    ticketId: string,
    limit = 50,
    offset = 0,
  ): Promise<Result<ReturnType<typeof toMessage>[]>> {
    try {
      const rows = await db
        .select()
        .from(supportMessages)
        .where(eq(supportMessages.ticketId, ticketId))
        .orderBy(desc(supportMessages.createdAt))
        .limit(limit)
        .offset(offset);
      return [rows.map(toMessage).reverse(), null];
    } catch (e) {
      return [null, asError(e, "getMessages")];
    }
  }

  static async linkTawkConversation(
    ticketId: string,
    tawkConversationId: string,
  ): Promise<Result<ReturnType<typeof toTicket>>> {
    return this.updateTicket(ticketId, { tawkConversationId });
  }

  // Categories
  @Transactional()
  static async createCategory(
    data: Omit<NewSupportCategory, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toCategory>>> {
    try {
      const [row] = await db.insert(supportCategories).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create category")];
      return [toCategory(row), null];
    } catch (e) {
      return [null, asError(e, "createCategory")];
    }
  }

  static async listCategories(activeOnly = true): Promise<Result<ReturnType<typeof toCategory>[]>> {
    try {
      const conditions = activeOnly ? [eq(supportCategories.isActive, true)] : [];
      const rows = await db
        .select()
        .from(supportCategories)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(supportCategories.sortOrder, supportCategories.name);
      return [rows.map(toCategory), null];
    } catch (e) {
      return [null, asError(e, "listCategories")];
    }
  }

  @Transactional()
  static async updateCategory(
    id: string,
    data: Partial<NewSupportCategory>,
  ): Promise<Result<ReturnType<typeof toCategory>>> {
    try {
      const [row] = await db
        .update(supportCategories)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(supportCategories.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Category not found")];
      return [toCategory(row), null];
    } catch (e) {
      return [null, asError(e, "updateCategory")];
    }
  }

  @Transactional()
  static async deleteCategory(id: string): Promise<Result<void>> {
    try {
      await db.delete(supportCategories).where(eq(supportCategories.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteCategory")];
    }
  }

  // Tawk.to Config
  static async getTawkConfig(): Promise<Result<ReturnType<typeof toTawkConfig> | null>> {
    try {
      const [row] = await db.select().from(tawkConfig).limit(1);
      return [row ? toTawkConfig(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getTawkConfig")];
    }
  }

  static async upsertTawkConfig(
    data: Omit<NewTawkConfig, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toTawkConfig>>> {
    try {
      const [existing] = await db.select().from(tawkConfig).limit(1);
      if (existing) {
        const [row] = await db
          .update(tawkConfig)
          .set({ ...data, updatedAt: new Date() })
          .where(eq(tawkConfig.id, existing.id))
          .returning();
        return [toTawkConfig(row!), null];
      } else {
        const [row] = await db.insert(tawkConfig).values(data).returning();
        return [toTawkConfig(row!), null];
      }
    } catch (e) {
      return [null, asError(e, "upsertTawkConfig")];
    }
  }

  // Webhook handler for Tawk.to
  static async handleTawkWebhook(
    event: string,
    payload: Record<string, unknown>,
  ): Promise<Result<void>> {
    try {
      switch (event) {
        case "chat_started": {
          // Create a ticket from chat
          const visitor = payload.visitor as Record<string, unknown>;
          const conversationId = payload.conversationId as string;
          
          // Try to find user by email
          let userId: string | null = null;
          if (visitor.email) {
            const [user] = await db
              .select({ id: users.id })
              .from(users)
              .where(eq(users.email, visitor.email as string))
              .limit(1);
            userId = user?.id ?? null;
          }

          if (userId) {
            await this.createTicket({
              userId,
              subject: `Chat: ${visitor.name || "Visitor"}`,
              description: `Started chat via Tawk.to. Visitor: ${visitor.name || "Unknown"} (${visitor.email || "No email"})`,
              category: "general",
              priority: "medium",
              tawkConversationId: conversationId,
              metadata: { source: "tawk_to", visitor },
            });
          }
          break;
        }
        case "chat_ended": {
          const conversationId = payload.conversationId as string;
          // Find ticket by conversation ID and update status
          const [ticket] = await db
            .select()
            .from(supportTickets)
            .where(eq(supportTickets.tawkConversationId, conversationId))
            .limit(1);
          if (ticket && ticket.status !== "closed" && ticket.status !== "resolved") {
            await this.updateTicket(ticket.id, { status: "waiting_customer" });
          }
          break;
        }
        case "message_sent": {
          // Could sync messages to support_messages table
          break;
        }
      }
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "handleTawkWebhook")];
    }
  }
}