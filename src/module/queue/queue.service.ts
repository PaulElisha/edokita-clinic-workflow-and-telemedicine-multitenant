/** @format */

import { db } from "@db/db.ts";
import { tokenQueue } from "@db/schema/clinic.ts";
import { eq, and, desc, sql } from "drizzle-orm";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";

export type TokenQueueStatus = "waiting" | "called" | "served" | "skipped";

export interface QueueEntry {
  id: string;
  clinicId: string;
  patientId: string;
  appointmentId: string | null;
  tokenNumber: number;
  status: TokenQueueStatus;
  issuedAt: Date;
  calledAt: Date | null;
  servedAt: Date | null;
}

function toQueueEntry(row: typeof tokenQueue.$inferSelect): QueueEntry {
  return {
    id: row.id,
    clinicId: row.clinicId,
    patientId: row.patientId,
    appointmentId: row.appointmentId,
    tokenNumber: row.tokenNumber,
    status: row.status as TokenQueueStatus,
    issuedAt: row.issuedAt,
    calledAt: row.calledAt,
    servedAt: row.servedAt,
  };
}

export class QueueService {
  static async getNextTokenNumber(clinicId: string): Promise<number> {
    const result = await db
      .select({ max: sql<number>`max(${tokenQueue.tokenNumber})` })
      .from(tokenQueue)
      .where(eq(tokenQueue.clinicId, clinicId));
    return (result[0]?.max ?? 0) + 1;
  }

  static async issueToken(
    clinicId: string,
    patientId: string,
    appointmentId?: string,
  ): Promise<Result<QueueEntry>> {
    try {
      const tokenNumber = await this.getNextTokenNumber(clinicId);
      const [row] = await db
        .insert(tokenQueue)
        .values({
          clinicId,
          patientId,
          appointmentId: appointmentId ?? null,
          tokenNumber,
          status: "waiting",
        })
        .returning();
      if (!row) return [null, APIError.internalServer("Failed to issue token")];
      return [toQueueEntry(row), null];
    } catch (e) {
      return [null, asError(e, "issueToken")];
    }
  }

  static async getQueue(clinicId: string): Promise<Result<QueueEntry[]>> {
    try {
      const rows = await db
        .select()
        .from(tokenQueue)
        .where(eq(tokenQueue.clinicId, clinicId))
        .orderBy(tokenQueue.tokenNumber);
      return [rows.map(toQueueEntry), null];
    } catch (e) {
      return [null, asError(e, "getQueue")];
    }
  }

  static async getWaitingQueue(clinicId: string): Promise<Result<QueueEntry[]>> {
    try {
      const rows = await db
        .select()
        .from(tokenQueue)
        .where(
          and(
            eq(tokenQueue.clinicId, clinicId),
            eq(tokenQueue.status, "waiting"),
          ),
        )
        .orderBy(tokenQueue.tokenNumber);
      return [rows.map(toQueueEntry), null];
    } catch (e) {
      return [null, asError(e, "getWaitingQueue")];
    }
  }

  static async callToken(
    queueId: string,
    clinicId: string,
  ): Promise<Result<QueueEntry>> {
    try {
      const [row] = await db
        .update(tokenQueue)
        .set({
          status: "called",
          calledAt: new Date(),
        })
        .where(and(eq(tokenQueue.id, queueId), eq(tokenQueue.clinicId, clinicId)))
        .returning();
      if (!row) return [null, APIError.notFound("Token not found")];
      return [toQueueEntry(row), null];
    } catch (e) {
      return [null, asError(e, "callToken")];
    }
  }

  static async serveToken(
    queueId: string,
    clinicId: string,
  ): Promise<Result<QueueEntry>> {
    try {
      const [row] = await db
        .update(tokenQueue)
        .set({
          status: "served",
          servedAt: new Date(),
        })
        .where(and(eq(tokenQueue.id, queueId), eq(tokenQueue.clinicId, clinicId)))
        .returning();
      if (!row) return [null, APIError.notFound("Token not found")];
      return [toQueueEntry(row), null];
    } catch (e) {
      return [null, asError(e, "serveToken")];
    }
  }

  static async skipToken(
    queueId: string,
    clinicId: string,
  ): Promise<Result<QueueEntry>> {
    try {
      const [row] = await db
        .update(tokenQueue)
        .set({ status: "skipped" })
        .where(and(eq(tokenQueue.id, queueId), eq(tokenQueue.clinicId, clinicId)))
        .returning();
      if (!row) return [null, APIError.notFound("Token not found")];
      return [toQueueEntry(row), null];
    } catch (e) {
      return [null, asError(e, "skipToken")];
    }
  }

  static async reorderQueue(
    clinicId: string,
    queueId: string,
    newTokenNumber: number,
  ): Promise<Result<QueueEntry>> {
    try {
      const [target] = await db
        .select()
        .from(tokenQueue)
        .where(and(eq(tokenQueue.id, queueId), eq(tokenQueue.clinicId, clinicId)))
        .limit(1);
      if (!target) return [null, APIError.notFound("Token not found")];

      const oldNumber = target.tokenNumber;
      if (newTokenNumber === oldNumber) return [toQueueEntry(target), null];

      if (newTokenNumber < oldNumber) {
        await db
          .update(tokenQueue)
          .set({ tokenNumber: sql`${tokenQueue.tokenNumber} + 1` })
          .where(
            and(
              eq(tokenQueue.clinicId, clinicId),
              eq(tokenQueue.status, "waiting"),
              sql`${tokenQueue.tokenNumber} >= ${newTokenNumber}`,
              sql`${tokenQueue.tokenNumber} < ${oldNumber}`,
            ),
          );
      } else {
        await db
          .update(tokenQueue)
          .set({ tokenNumber: sql`${tokenQueue.tokenNumber} - 1` })
          .where(
            and(
              eq(tokenQueue.clinicId, clinicId),
              eq(tokenQueue.status, "waiting"),
              sql`${tokenQueue.tokenNumber} > ${oldNumber}`,
              sql`${tokenQueue.tokenNumber} <= ${newTokenNumber}`,
            ),
          );
      }

      const [updated] = await db
        .update(tokenQueue)
        .set({ tokenNumber: newTokenNumber })
        .where(and(eq(tokenQueue.id, queueId), eq(tokenQueue.clinicId, clinicId)))
        .returning();
      return [toQueueEntry(updated!), null];
    } catch (e) {
      return [null, asError(e, "reorderQueue")];
    }
  }

  static async getCurrentToken(clinicId: string): Promise<Result<QueueEntry | null>> {
    try {
      const [row] = await db
        .select()
        .from(tokenQueue)
        .where(
          and(
            eq(tokenQueue.clinicId, clinicId),
            eq(tokenQueue.status, "called"),
          ),
        )
        .orderBy(desc(tokenQueue.calledAt))
        .limit(1);
      return [row ? toQueueEntry(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getCurrentToken")];
    }
  }

  static async getPatientPosition(
    clinicId: string,
    patientId: string,
  ): Promise<Result<number | null>> {
    try {
      const [entry] = await db
        .select({ tokenNumber: tokenQueue.tokenNumber })
        .from(tokenQueue)
        .where(
          and(
            eq(tokenQueue.clinicId, clinicId),
            eq(tokenQueue.patientId, patientId),
            eq(tokenQueue.status, "waiting"),
          ),
        )
        .orderBy(tokenQueue.tokenNumber)
        .limit(1);
      return [entry?.tokenNumber ?? null, null];
    } catch (e) {
      return [null, asError(e, "getPatientPosition")];
    }
  }

  static async clearServedTokens(clinicId: string): Promise<Result<number>> {
    try {
      const result = await db
        .delete(tokenQueue)
        .where(
          and(
            eq(tokenQueue.clinicId, clinicId),
            eq(tokenQueue.status, "served"),
          ),
        );
      return [result.rowCount ?? 0, null];
    } catch (e) {
      return [null, asError(e, "clearServedTokens")];
    }
  }
}