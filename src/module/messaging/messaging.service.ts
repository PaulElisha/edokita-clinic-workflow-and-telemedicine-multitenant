/** @format */

import { z } from "zod";
import { db } from "@db/db.ts";
import { Transactional } from "@db/transaction.ts";
import {
 conversationMessages,
 conversationThreads,
 threadReads,
} from "@db/schema/messaging.ts";
import type { AuthUser } from "@module/user/helper.ts";
import * as APIError from "@error/APIError.ts";
import { countParam } from "@shared/schemas/common.ts";
import type { ListResult, Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { asc, desc, eq, or } from "drizzle-orm";
import {
 loadThread,
 notifyRecipients,
 persistMessage,
 type MessageRow,
 type ThreadRow,
} from "@module/messaging/helper.ts";

export const threadBodySchema = z.object({
 patientId: z.string().optional(),
 practitionerId: z.string().optional(),
 subject: z.string().max(255).optional(),
});
export type CreateThreadInput = z.infer<typeof threadBodySchema>;

export const messageBodySchema = z.object({
 body: z.string().min(1).max(10000),
});
export type SendMessageInput = z.infer<typeof messageBodySchema>;

export const threadListQuerySchema = z.object({
 _count: countParam.default(100),
});
export type ThreadListQuery = z.infer<typeof threadListQuerySchema>;

export class MessagingService {
static listThreads = async (
   query: ThreadListQuery,
   user: AuthUser,
  ): Promise<Result<ListResult<ThreadRow>>> => {
  try {
    if (user.accountType === "staff" && user.activeStaff?.staffRole === "admin") {
    const rows = await db
     .select()
     .from(conversationThreads)
     .orderBy(desc(conversationThreads.lastMessageAt))
     .limit(query._count);
    return [{ total: rows.length, items: rows }, null];
   }

   const filters = [];
   if (user.medplum.patientId)
    filters.push(eq(conversationThreads.patientId, user.medplum.patientId));
   if (user.medplum.practitionerId)
    filters.push(
     eq(conversationThreads.practitionerId, user.medplum.practitionerId),
    );
   filters.push(eq(conversationThreads.createdBy, user.id));

   const rows = await db
    .select()
    .from(conversationThreads)
    .where(or(...filters))
    .orderBy(desc(conversationThreads.lastMessageAt))
    .limit(query._count);
   return [{ total: rows.length, items: rows }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 @Transactional()
 static async createThread(
  input: CreateThreadInput,
  user: AuthUser,
 ): Promise<Result<ThreadRow>> {
  try {
   const patientId = user.medplum.patientId ?? input.patientId;
   const practitionerId = user.medplum.practitionerId ?? input.practitionerId;
   if (!patientId && !practitionerId) {
    return [
     null,
     APIError.badRequest("A patientId or practitionerId is required"),
    ];
   }

   const [row] = await db
    .insert(conversationThreads)
    .values({
     subject: input.subject,
     patientId,
     practitionerId,
     createdBy: user.id,
     lastMessageAt: new Date(),
    })
    .returning();
   if (!row) return [null, asError("Failed to create conversation")];
   return [row, null];
  } catch (e) {
   return [null, asError(e)];
  }
 }

 static listMessages = async (
  threadId: string,
  user: AuthUser,
  _query: ThreadListQuery,
 ): Promise<Result<ListResult<MessageRow>>> => {
  try {
   const [thread, terr] = await loadThread(threadId, user);
   if (terr || !thread) return [null, terr];

   const rows = await db
    .select()
    .from(conversationMessages)
    .where(eq(conversationMessages.threadId, thread.id))
    .orderBy(asc(conversationMessages.createdAt));
   return [{ total: rows.length, items: rows }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 };

 @Transactional()
 static async send(
  threadId: string,
  input: SendMessageInput,
  user: AuthUser,
 ): Promise<Result<MessageRow>> {
  try {
   const [thread, terr] = await loadThread(threadId, user);
   if (terr || !thread) return [null, terr];

   const row = await persistMessage(thread.id, user.id, input.body);
   await notifyRecipients(thread, user);
   return [row, null];
  } catch (e) {
   return [null, asError(e)];
  }
 }

 @Transactional()
 static async markRead(
  threadId: string,
  user: AuthUser,
 ): Promise<Result<{ success: true }>> {
  try {
   const [thread, terr] = await loadThread(threadId, user);
   if (terr || !thread) return [null, terr];
   await db
    .insert(threadReads)
    .values({
     threadId: thread.id,
     userId: user.id,
     lastReadAt: new Date(),
    })
    .onConflictDoUpdate({
     target: [threadReads.threadId, threadReads.userId],
     set: { lastReadAt: new Date() },
    });
   return [{ success: true }, null];
  } catch (e) {
   return [null, asError(e)];
  }
 }
}

