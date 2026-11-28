/** @format */

import { Transactional } from "@db/transaction.ts";
import { db } from "@db/db.ts";
import {
  labTests,
  labPackages,
  labOrders,
  labOrderItems,
  labResults,
  labTimeSlots,
} from "@db/schema/lab-marketplace.ts";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import type {
  LabTest,
  NewLabTest,
  LabPackage,
  NewLabPackage,
  LabOrder,
  NewLabOrder,
  LabOrderItem,
  LabResult,
  NewLabResult,
  LabTimeSlot,
  NewLabTimeSlot,
} from "@db/schema/lab-marketplace.ts";
import { v4 as uuidv4 } from "uuid";

function toLabTest(row: LabTest) {
  return {
    id: row.id,
    clinicId: row.clinicId,
    name: row.name,
    description: row.description,
    category: row.category,
    loincCode: row.loincCode,
    priceNgn: row.priceNgn,
    priceCad: row.priceCad,
    priceUsd: row.priceUsd,
    currency: row.currency,
    sampleType: row.sampleType,
    preparationInstructions: row.preparationInstructions,
    turnaroundHours: row.turnaroundHours,
    homeCollectionAvailable: row.homeCollectionAvailable,
    homeCollectionFeeNgn: row.homeCollectionFeeNgn,
    homeCollectionFeeCad: row.homeCollectionFeeCad,
    homeCollectionFeeUsd: row.homeCollectionFeeUsd,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLabPackage(row: LabPackage) {
  return {
    id: row.id,
    clinicId: row.clinicId,
    name: row.name,
    description: row.description,
    testIds: row.testIds,
    priceNgn: row.priceNgn,
    priceCad: row.priceCad,
    priceUsd: row.priceUsd,
    currency: row.currency,
    discountPercent: row.discountPercent,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLabOrder(row: LabOrder) {
  return {
    id: row.id,
    patientId: row.patientId,
    clinicId: row.clinicId,
    practitionerId: row.practitionerId,
    orderNumber: row.orderNumber,
    collectionType: row.collectionType,
    status: row.status,
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    collectedAt: row.collectedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    address: row.address,
    collectorId: row.collectorId,
    totalAmountMinor: row.totalAmountMinor,
    currency: row.currency,
    paymentStatus: row.paymentStatus,
    paymentId: row.paymentId,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLabOrderItem(row: LabOrderItem) {
  return {
    id: row.id,
    orderId: row.orderId,
    testId: row.testId,
    quantity: row.quantity,
    unitPriceMinor: row.unitPriceMinor,
    status: row.status,
    resultId: row.resultId,
    createdAt: row.createdAt.toISOString(),
  };
}

function toLabResult(row: LabResult) {
  return {
    id: row.id,
    orderId: row.orderId,
    orderItemId: row.orderItemId,
    patientId: row.patientId,
    clinicId: row.clinicId,
    practitionerId: row.practitionerId,
    medplumDiagnosticReportId: row.medplumDiagnosticReportId,
    pdfUrl: row.pdfUrl,
    pdfStorageKey: row.pdfStorageKey,
    observations: row.observations,
    status: row.status,
    verifiedBy: row.verifiedBy,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLabTimeSlot(row: LabTimeSlot) {
  return {
    id: row.id,
    clinicId: row.clinicId,
    dayOfWeek: row.dayOfWeek,
    startTime: row.startTime,
    endTime: row.endTime,
    slotDurationMinutes: row.slotDurationMinutes,
    maxAppointmentsPerSlot: row.maxAppointmentsPerSlot,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function generateOrderNumber(): string {
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, "");
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
  return `LAB-${dateStr}-${random}`;
}

export class LabMarketplaceService {
  // Lab Tests
  @Transactional()
  static async createLabTest(
    data: Omit<NewLabTest, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toLabTest>>> {
    try {
      const [row] = await db.insert(labTests).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create lab test")];
      return [toLabTest(row), null];
    } catch (e) {
      return [null, asError(e, "createLabTest")];
    }
  }

  static async getLabTest(id: string): Promise<Result<ReturnType<typeof toLabTest> | null>> {
    try {
      const [row] = await db.select().from(labTests).where(eq(labTests.id, id)).limit(1);
      return [row ? toLabTest(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getLabTest")];
    }
  }

  static async listLabTests(
    clinicId: string,
    category?: string,
    activeOnly = true,
  ): Promise<Result<ReturnType<typeof toLabTest>[]>> {
    try {
      const conditions = [eq(labTests.clinicId, clinicId)];
      if (category) conditions.push(eq(labTests.category, category));
      if (activeOnly) conditions.push(eq(labTests.isActive, true));

      const rows = await db
        .select()
        .from(labTests)
        .where(and(...conditions))
        .orderBy(labTests.name);
      return [rows.map(toLabTest), null];
    } catch (e) {
      return [null, asError(e, "listLabTests")];
    }
  }

  @Transactional()
  static async updateLabTest(
    id: string,
    data: Partial<NewLabTest>,
  ): Promise<Result<ReturnType<typeof toLabTest>>> {
    try {
      const [row] = await db
        .update(labTests)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(labTests.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Lab test not found")];
      return [toLabTest(row), null];
    } catch (e) {
      return [null, asError(e, "updateLabTest")];
    }
  }

  @Transactional()
  static async deleteLabTest(id: string): Promise<Result<void>> {
    try {
      await db.delete(labTests).where(eq(labTests.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteLabTest")];
    }
  }

  // Lab Packages
  @Transactional()
  static async createLabPackage(
    data: Omit<NewLabPackage, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toLabPackage>>> {
    try {
      const [row] = await db.insert(labPackages).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create lab package")];
      return [toLabPackage(row), null];
    } catch (e) {
      return [null, asError(e, "createLabPackage")];
    }
  }

  static async getLabPackage(id: string): Promise<Result<ReturnType<typeof toLabPackage> | null>> {
    try {
      const [row] = await db.select().from(labPackages).where(eq(labPackages.id, id)).limit(1);
      return [row ? toLabPackage(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getLabPackage")];
    }
  }

  static async listLabPackages(
    clinicId: string,
    activeOnly = true,
  ): Promise<Result<ReturnType<typeof toLabPackage>[]>> {
    try {
      const conditions = [eq(labPackages.clinicId, clinicId)];
      if (activeOnly) conditions.push(eq(labPackages.isActive, true));

      const rows = await db
        .select()
        .from(labPackages)
        .where(and(...conditions))
        .orderBy(labPackages.name);
      return [rows.map(toLabPackage), null];
    } catch (e) {
      return [null, asError(e, "listLabPackages")];
    }
  }

  @Transactional()
  static async updateLabPackage(
    id: string,
    data: Partial<NewLabPackage>,
  ): Promise<Result<ReturnType<typeof toLabPackage>>> {
    try {
      const [row] = await db
        .update(labPackages)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(labPackages.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Lab package not found")];
      return [toLabPackage(row), null];
    } catch (e) {
      return [null, asError(e, "updateLabPackage")];
    }
  }

  @Transactional()
  static async deleteLabPackage(id: string): Promise<Result<void>> {
    try {
      await db.delete(labPackages).where(eq(labPackages.id, id));
      return [undefined, null];
    } catch (e) {
      return [null, asError(e, "deleteLabPackage")];
    }
  }

  // Lab Orders
  @Transactional()
  static async createLabOrder(
    data: Omit<NewLabOrder, "id" | "orderNumber" | "createdAt" | "updatedAt"> & { items: Array<{ testId: string; quantity: number }> },
  ): Promise<Result<ReturnType<typeof toLabOrder>>> {
    try {
      const orderNumber = generateOrderNumber();

      // Calculate total amount
      let totalAmount = 0;
      for (const item of data.items) {
        const [test] = await db.select().from(labTests).where(eq(labTests.id, item.testId)).limit(1);
        if (test) {
          const price = data.currency === "NGN" ? test.priceNgn : data.currency === "CAD" ? test.priceCad : test.priceUsd;
          if (price) totalAmount += price * item.quantity;
        }
      }

      // Add home collection fee if applicable
      if (data.collectionType === "home_collection") {
        for (const item of data.items) {
          const [test] = await db.select().from(labTests).where(eq(labTests.id, item.testId)).limit(1);
          if (test && test.homeCollectionAvailable) {
            const fee = data.currency === "NGN" ? test.homeCollectionFeeNgn : data.currency === "CAD" ? test.homeCollectionFeeCad : test.homeCollectionFeeUsd;
            if (fee) totalAmount += fee * item.quantity;
          }
        }
      }

      const [order] = await db
        .insert(labOrders)
        .values({
          ...data,
          orderNumber,
          totalAmountMinor: totalAmount,
        })
        .returning();

      if (!order) return [null, APIError.internalServer("Failed to create lab order")];

      // Create order items
      for (const item of data.items) {
        const [test] = await db.select().from(labTests).where(eq(labTests.id, item.testId)).limit(1);
        if (test) {
          const price = data.currency === "NGN" ? test.priceNgn : data.currency === "CAD" ? test.priceCad : test.priceUsd;
          if (price) {
            await db.insert(labOrderItems).values({
              orderId: order.id,
              testId: item.testId,
              quantity: item.quantity,
              unitPriceMinor: price,
            });
          }
        }
      }

      return [toLabOrder(order), null];
    } catch (e) {
      return [null, asError(e, "createLabOrder")];
    }
  }

  static async getLabOrder(id: string): Promise<Result<ReturnType<typeof toLabOrder> | null>> {
    try {
      const [row] = await db.select().from(labOrders).where(eq(labOrders.id, id)).limit(1);
      return [row ? toLabOrder(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getLabOrder")];
    }
  }

  static async listLabOrders(
    clinicId: string,
    patientId?: string,
    status?: string,
  ): Promise<Result<ReturnType<typeof toLabOrder>[]>> {
    try {
      const conditions = [eq(labOrders.clinicId, clinicId)];
      if (patientId) conditions.push(eq(labOrders.patientId, patientId));
      if (status) conditions.push(eq(labOrders.status, status));

      const rows = await db
        .select()
        .from(labOrders)
        .where(and(...conditions))
        .orderBy(desc(labOrders.createdAt));
      return [rows.map(toLabOrder), null];
    } catch (e) {
      return [null, asError(e, "listLabOrders")];
    }
  }

  static async getLabOrderWithItems(orderId: string): Promise<Result<{ order: ReturnType<typeof toLabOrder>; items: ReturnType<typeof toLabOrderItem>[] } | null>> {
    try {
      const [order] = await db.select().from(labOrders).where(eq(labOrders.id, orderId)).limit(1);
      if (!order) return [null, null];

      const items = await db.select().from(labOrderItems).where(eq(labOrderItems.orderId, orderId));
      return [{ order: toLabOrder(order), items: items.map(toLabOrderItem) }, null];
    } catch (e) {
      return [null, asError(e, "getLabOrderWithItems")];
    }
  }

  @Transactional()
  static async updateLabOrderStatus(
    id: string,
    status: LabOrder["status"],
    additionalData?: Partial<LabOrder>,
  ): Promise<Result<ReturnType<typeof toLabOrder>>> {
    try {
      const updateData: Partial<LabOrder> = { status, ...additionalData, updatedAt: new Date() };
      if (status === "collected") updateData.collectedAt = new Date();
      if (status === "completed") updateData.completedAt = new Date();

      const [row] = await db
        .update(labOrders)
        .set(updateData)
        .where(eq(labOrders.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Lab order not found")];
      return [toLabOrder(row), null];
    } catch (e) {
      return [null, asError(e, "updateLabOrderStatus")];
    }
  }

  static async assignCollector(
    orderId: string,
    collectorId: string,
  ): Promise<Result<ReturnType<typeof toLabOrder>>> {
    return this.updateLabOrderStatus(orderId, "confirmed", { collectorId });
  }

  // Lab Results
  @Transactional()
  static async createLabResult(
    data: Omit<NewLabResult, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toLabResult>>> {
    try {
      const [row] = await db.insert(labResults).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create lab result")];

      // Update order item status
      await db
        .update(labOrderItems)
        .set({ status: "completed", resultId: row.id })
        .where(eq(labOrderItems.id, data.orderItemId));

      // Check if all items are completed
      const [order] = await db.select().from(labOrders).where(eq(labOrders.id, data.orderId)).limit(1);
      if (order) {
        const items = await db.select().from(labOrderItems).where(eq(labOrderItems.orderId, data.orderId));
        const allCompleted = items.every((item) => item.status === "completed");
        if (allCompleted) {
          await db.update(labOrders).set({ status: "completed", completedAt: new Date() }).where(eq(labOrders.id, data.orderId));
        }
      }

      return [toLabResult(row), null];
    } catch (e) {
      return [null, asError(e, "createLabResult")];
    }
  }

  static async getLabResult(id: string): Promise<Result<ReturnType<typeof toLabResult> | null>> {
    try {
      const [row] = await db.select().from(labResults).where(eq(labResults.id, id)).limit(1);
      return [row ? toLabResult(row) : null, null];
    } catch (e) {
      return [null, asError(e, "getLabResult")];
    }
  }

  static async listLabResults(
    orderId: string,
  ): Promise<Result<ReturnType<typeof toLabResult>[]>> {
    try {
      const rows = await db
        .select()
        .from(labResults)
        .where(eq(labResults.orderId, orderId))
        .orderBy(desc(labResults.createdAt));
      return [rows.map(toLabResult), null];
    } catch (e) {
      return [null, asError(e, "listLabResults")];
    }
  }

  @Transactional()
  static async updateLabResult(
    id: string,
    data: Partial<NewLabResult>,
  ): Promise<Result<ReturnType<typeof toLabResult>>> {
    try {
      const [row] = await db
        .update(labResults)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(labResults.id, id))
        .returning();
      if (!row) return [null, APIError.notFound("Lab result not found")];
      return [toLabResult(row), null];
    } catch (e) {
      return [null, asError(e, "updateLabResult")];
    }
  }

  static async verifyLabResult(
    id: string,
    verifiedBy: string,
    status: "verified" | "final" | "amended" = "verified",
  ): Promise<Result<ReturnType<typeof toLabResult>>> {
    return this.updateLabResult(id, {
      status,
      verifiedBy,
      verifiedAt: new Date(),
    });
  }

  // Lab Time Slots
  @Transactional()
  static async createTimeSlot(
    data: Omit<NewLabTimeSlot, "id" | "createdAt" | "updatedAt">,
  ): Promise<Result<ReturnType<typeof toLabTimeSlot>>> {
    try {
      const [row] = await db.insert(labTimeSlots).values(data).returning();
      if (!row) return [null, APIError.internalServer("Failed to create time slot")];
      return [toLabTimeSlot(row), null];
    } catch (e) {
      return [null, asError(e, "createTimeSlot")];
    }
  }

  static async listTimeSlots(
    clinicId: string,
    dayOfWeek?: number,
  ): Promise<Result<ReturnType<typeof toLabTimeSlot>[]>> {
    try {
      const conditions = [eq(labTimeSlots.clinicId, clinicId), eq(labTimeSlots.isActive, true)];
      if (dayOfWeek !== undefined) conditions.push(eq(labTimeSlots.dayOfWeek, dayOfWeek));

      const rows = await db
        .select()
        .from(labTimeSlots)
        .where(and(...conditions))
        .orderBy(labTimeSlots.dayOfWeek, labTimeSlots.startTime);
      return [rows.map(toLabTimeSlot), null];
    } catch (e) {
      return [null, asError(e, "listTimeSlots")];
    }
  }

  static async getAvailableSlots(
    clinicId: string,
    date: string, // YYYY-MM-DD
  ): Promise<Result<{ start: string; end: string }[]>> {
    try {
      const day = new Date(date).getDay();
      const slots = await this.listTimeSlots(clinicId, day);
      if (slots[1] || !slots[0]) return [[], slots[1]];

      // Check existing orders for this date
      const existingOrders = await db
        .select({ scheduledAt: labOrders.scheduledAt })
        .from(labOrders)
        .where(
          and(
            eq(labOrders.clinicId, clinicId),
            eq(labOrders.collectionType, "lab_visit"),
            sql`DATE(${labOrders.scheduledAt}) = ${date}`,
          ),
        );

      const bookedTimes = new Set(existingOrders.map((o) => o.scheduledAt?.toISOString().slice(11, 16)));

      const available: { start: string; end: string }[] = [];
      for (const slot of slots[0]) {
        const [startH, startM] = slot.startTime.split(":").map(Number);
        const [endH, endM] = slot.endTime.split(":").map(Number);
        const duration = slot.slotDurationMinutes;

        let current = startH * 60 + startM;
        const end = endH * 60 + endM;

        while (current + duration <= end) {
          const timeStr = `${String(Math.floor(current / 60)).padStart(2, "0")}:${String(current % 60).padStart(2, "0")}`;
          if (!bookedTimes.has(timeStr)) {
            const endTime = current + duration;
            const endStr = `${String(Math.floor(endTime / 60)).padStart(2, "0")}:${String(endTime % 60).padStart(2, "0")}`;
            available.push({
              start: `${date}T${timeStr}:00`,
              end: `${date}T${endStr}:00`,
            });
          }
          current += duration;
        }
      }

      return [available, null];
    } catch (e) {
      return [null, asError(e, "getAvailableSlots")];
    }
  }
}