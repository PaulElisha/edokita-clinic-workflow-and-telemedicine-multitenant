/** @format */

import { Transactional } from "@db/transaction.ts";
import { db } from "@db/db.ts";
import { episodesOfCare, carePlans, goals } from "@db/schema/careplan.ts";
import { eq, and, desc } from "drizzle-orm";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import type { EpisodeOfCare, NewEpisodeOfCare, CarePlan, NewCarePlan, Goal, NewGoal } from "@db/schema/careplan.ts";
import type { MedplumContext } from "@medplum";

function toEpisodeOfCare(row: EpisodeOfCare) {
  return {
    id: row.id,
    patientId: row.patientId,
    clinicId: row.clinicId,
    managingPractitionerId: row.managingPractitionerId,
    medplumEpisodeOfCareId: row.medplumEpisodeOfCareId,
    type: row.type,
    diagnosis: row.diagnosis,
    periodStart: row.periodStart.toISOString(),
    periodEnd: row.periodEnd?.toISOString() ?? null,
    status: row.status,
    priority: row.priority,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCarePlan(row: CarePlan) {
  return {
    id: row.id,
    episodeOfCareId: row.episodeOfCareId,
    patientId: row.patientId,
    clinicId: row.clinicId,
    practitionerId: row.practitionerId,
    medplumCarePlanId: row.medplumCarePlanId,
    title: row.title,
    description: row.description,
    category: row.category,
    status: row.status,
    intent: row.intent,
    periodStart: row.periodStart?.toISOString() ?? null,
    periodEnd: row.periodEnd?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toGoal(row: Goal) {
  return {
    id: row.id,
    carePlanId: row.carePlanId,
    patientId: row.patientId,
    clinicId: row.clinicId,
    practitionerId: row.practitionerId,
    medplumGoalId: row.medplumGoalId,
    description: row.description,
    target: row.target,
    status: row.status,
    priority: row.priority,
    startDate: row.startDate?.toISOString() ?? null,
    dueDate: row.dueDate?.toISOString() ?? null,
    outcome: row.outcome,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class CarePlanService {
  // EpisodeOfCare methods
  @Transactional()
  static async createEpisodeOfCare(
    data: Omit<NewEpisodeOfCare, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toEpisodeOfCare>>> {
    try {
      const [row] = await db.insert(episodesOfCare).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create episode of care")];
      return [toEpisodeOfCare(row), null];
    } catch (e) {
      return [null, asError(e, "createEpisodeOfCare")];
    }
  }

  static async getEpisodeOfCare(id: string): Promise<Result<ReturnType<typeof toEpisodeOfCare> | null>> {
    try {
      const [row] = await db.select().from(episodesOfCare).where(eq(episodesOfCare.id, id)).limit(1);
      return [row ? toEpisodeOfCare(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getEpisodeOfCare")];
    }
  }

  static async listEpisodesOfCare(
    patientId: string,
    clinicId: string,
    status?: string,
  ): Promise<Result<ReturnType<typeof toEpisodeOfCare>[]>> {
    try {
      const conditions = [
        eq(episodesOfCare.patientId, patientId),
        eq(episodesOfCare.clinicId, clinicId),
      ];
      if (status) conditions.push(eq(episodesOfCare.status, status));

      const rows = await db
        .select()
        .from(episodesOfCare)
        .where(and(...conditions))
        .orderBy(desc(episodesOfCare.createdAt));
      return [rows.map(toEpisodeOfCare), null];
    } catch (e) {
      return [null, asError(e, "listEpisodesOfCare")];
    }
  }

  @Transactional()
  static async updateEpisodeOfCare(
    id: string,
    data: Partial<NewEpisodeOfCare>,
  ): Promise<Result<ReturnType<typeof toEpisodeOfCare>>> {
    try {
      const [row] = await db
        .update(episodesOfCare)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(episodesOfCare.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Episode of care not found")];
      return [toEpisodeOfCare(row), null];
    } catch (e) {
      return [null, asError(e, "updateEpisodeOfCare")];
    }
  }

  // CarePlan methods
  @Transactional()
  static async createCarePlan(
    data: Omit<NewCarePlan, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toCarePlan>>> {
    try {
      const [row] = await db.insert(carePlans).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create care plan")];
      return [toCarePlan(row), null];
    } catch (e) {
      return [null, asError(e, "createCarePlan")];
    }
  }

  static async getCarePlan(id: string): Promise<Result<ReturnType<typeof toCarePlan> | null>> {
    try {
      const [row] = await db.select().from(carePlans).where(eq(carePlans.id, id)).limit(1);
      return [row ? toCarePlan(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getCarePlan")];
    }
  }

  static async listCarePlans(
    episodeOfCareId: string,
    clinicId: string,
    status?: string,
  ): Promise<Result<ReturnType<typeof toCarePlan>[]>> {
    try {
      const conditions = [
        eq(carePlans.episodeOfCareId, episodeOfCareId),
        eq(carePlans.clinicId, clinicId),
      ];
      if (status) conditions.push(eq(carePlans.status, status));

      const rows = await db
        .select()
        .from(carePlans)
        .where(and(...conditions))
        .orderBy(desc(carePlans.createdAt));
      return [rows.map(toCarePlan), null];
    } catch (e) {
      return [null, asError(e, "listCarePlans")];
    }
  }

  @Transactional()
  static async updateCarePlan(
    id: string,
    data: Partial<NewCarePlan>,
  ): Promise<Result<ReturnType<typeof toCarePlan>>> {
    try {
      const [row] = await db
        .update(carePlans)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(carePlans.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Care plan not found")];
      return [toCarePlan(row), null];
    } catch (e) {
      return [null, asError(e, "updateCarePlan")];
    }
  }

  // Goal methods
  @Transactional()
  static async createGoal(
    data: Omit<NewGoal, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toGoal>>> {
    try {
      const [row] = await db.insert(goals).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create goal")];
      return [toGoal(row), null];
    } catch (e) {
      return [null, asError(e, "createGoal")];
    }
  }

  static async getGoal(id: string): Promise<Result<ReturnType<typeof toGoal> | null>> {
    try {
      const [row] = await db.select().from(goals).where(eq(goals.id, id)).limit(1);
      return [row ? toGoal(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getGoal")];
    }
  }

  static async listGoals(
    carePlanId: string,
    clinicId: string,
    status?: string,
  ): Promise<Result<ReturnType<typeof toGoal>[]>> {
    try {
      const conditions = [
        eq(goals.carePlanId, carePlanId),
        eq(goals.clinicId, clinicId),
      ];
      if (status) conditions.push(eq(goals.status, status));

      const rows = await db
        .select()
        .from(goals)
        .where(and(...conditions))
        .orderBy(desc(goals.createdAt));
      return [rows.map(toGoal), null];
    } catch (e) {
      return [null, asError(e, "listGoals")];
    }
  }

  @Transactional()
  static async updateGoal(
    id: string,
    data: Partial<NewGoal>,
  ): Promise<Result<ReturnType<typeof toGoal>>> {
    try {
      const [row] = await db
        .update(goals)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(goals.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Goal not found")];
      return [toGoal(row), null];
    } catch (e) {
      return [null, asError(e, "updateGoal")];
    }
  }

  // Medplum sync methods
  static async syncEpisodeOfCareToMedplum(
    episodeId: string,
    ctx: MedplumContext,
  ): Promise<Result<string>> {
    try {
      const [episode, err] = await this.getEpisodeOfCare(episodeId);
      if (err || !episode) return [null, err ?? APIError.notFound("Episode not found")];

      const episodeResource = {
        resourceType: "EpisodeOfCare",
        status: episode.status,
        type: [{ text: episode.type }],
        patient: { reference: `Patient/${episode.patientId}` },
        period: {
          start: episode.periodStart,
          ...(episode.periodEnd ? { end: episode.periodEnd } : {}),
        },
        ...(episode.diagnosis ? { diagnosis: episode.diagnosis } : {}),
        ...(episode.managingPractitionerId
          ? { managingOrganization: { reference: `Practitioner/${episode.managingPractitionerId}` } }
          : {}),
        ...(episode.notes ? { note: [{ text: episode.notes }] } : {}),
      } as any;

      let medplumId = episode.medplumEpisodeOfCareId;
      if (medplumId) {
        await ctx.client.updateResource({ ...episodeResource, id: medplumId });
      } else {
        const created = await ctx.client.createResource(episodeResource);
        medplumId = created.id!;
        await db
          .update(episodesOfCare)
          .set({ medplumEpisodeOfCareId: medplumId })
          .where(eq(episodesOfCare.id, episodeId));
      }

      return [medplumId, null];
    } catch (e) {
      return [null, asError(e, "syncEpisodeOfCareToMedplum")];
    }
  }

  static async syncCarePlanToMedplum(
    carePlanId: string,
    ctx: MedplumContext,
  ): Promise<Result<string>> {
    try {
      const [carePlan, err] = await this.getCarePlan(carePlanId);
      if (err || !carePlan) return [null, err ?? APIError.notFound("Care plan not found")];

      const carePlanResource = {
        resourceType: "CarePlan",
        title: carePlan.title,
        description: carePlan.description,
        category: carePlan.category ?? [],
        status: carePlan.status,
        intent: carePlan.intent,
        patient: { reference: `Patient/${carePlan.patientId}` },
        ...(carePlan.periodStart
          ? {
              period: {
                start: carePlan.periodStart,
                ...(carePlan.periodEnd ? { end: carePlan.periodEnd } : {}),
              },
            }
          : {}),
      } as any;

      let medplumId = carePlan.medplumCarePlanId;
      if (medplumId) {
        await ctx.client.updateResource({ ...carePlanResource, id: medplumId });
      } else {
        const created = await ctx.client.createResource(carePlanResource);
        medplumId = created.id!;
        await db
          .update(carePlans)
          .set({ medplumCarePlanId: medplumId })
          .where(eq(carePlans.id, carePlanId));
      }

      return [medplumId, null];
    } catch (e) {
      return [null, asError(e, "syncCarePlanToMedplum")];
    }
  }

  static async syncGoalToMedplum(
    goalId: string,
    ctx: MedplumContext,
  ): Promise<Result<string>> {
    try {
      const [goal, err] = await this.getGoal(goalId);
      if (err || !goal) return [null, err ?? APIError.notFound("Goal not found")];

      const goalResource = {
        resourceType: "Goal",
        lifecycleStatus: goal.status,
        description: goal.description,
        target: goal.target ?? [],
        ...(goal.startDate ? { startDate: goal.startDate.split("T")[0] } : {}),
        ...(goal.dueDate && Array.isArray(goal.target) && goal.target.length > 0
          ? { target: [{ ...(goal.target[0] as Record<string, unknown>), dueDate: goal.dueDate.split("T")[0] }] }
          : {}),
        ...(goal.outcome ? { outcome: goal.outcome } : {}),
      } as any;

      let medplumId = goal.medplumGoalId;
      if (medplumId) {
        await ctx.client.updateResource({ ...goalResource, id: medplumId });
      } else {
        const created = await ctx.client.createResource(goalResource);
        medplumId = created.id!;
        await db
          .update(goals)
          .set({ medplumGoalId: medplumId })
          .where(eq(goals.id, goalId));
      }

      return [medplumId, null];
    } catch (e) {
      return [null, asError(e, "syncGoalToMedplum")];
    }
  }
}