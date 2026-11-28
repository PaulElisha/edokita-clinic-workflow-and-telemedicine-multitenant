/** @format */

import type { Response } from "express";
import { z } from "zod";
import asyncHandler from "@shared/util/async-handler.ts";
import { QueueService, type QueueEntry } from "@module/queue/queue.service.ts";
import type { MedplumRequest } from "@shared/http.ts";
import * as APIError from "@error/APIError.ts";
import {
  notifyQueueUpdated,
  notifyTokenCalled,
  notifyTokenServed,
  notifyTokenSkipped,
  notifyPatientPosition,
} from "@module/queue/queue.ws.ts";

export const issueTokenSchema = z.object({
  patientId: z.string().min(1),
  appointmentId: z.string().optional(),
});

export type IssueTokenInput = z.infer<typeof issueTokenSchema>;

export const callTokenSchema = z.object({
  queueId: z.string().uuid(),
});

export const serveTokenSchema = z.object({
  queueId: z.string().uuid(),
});

export const skipTokenSchema = z.object({
  queueId: z.string().uuid(),
});

export const reorderSchema = z.object({
  queueId: z.string().uuid(),
  newTokenNumber: z.number().int().positive(),
});

export const issueToken = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }, unknown, IssueTokenInput>, res: Response) => {
    const { clinicId } = req.params;
    const { patientId, appointmentId } = req.body;

    const [token, err] = await QueueService.issueToken(clinicId, patientId, appointmentId);
    if (err) throw err;

    const [queue, queueErr] = await QueueService.getWaitingQueue(clinicId);
    if (!queueErr && queue) {
      notifyQueueUpdated(clinicId, queue);
    }

    if (token) {
      notifyPatientPosition(clinicId, patientId, token.tokenNumber);
    }

    res.status(201).json({ success: true, data: token });
  },
);

export const getQueue = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const { clinicId } = req.params;
    const { status } = req.query;

    let queue: QueueEntry[];
    let err: Error | null;

    if (status === "waiting") {
      const result = await QueueService.getWaitingQueue(clinicId);
      queue = result[0] ?? [];
      err = result[1];
      if (err) throw err;
    } else {
      const result = await QueueService.getQueue(clinicId);
      queue = result[0] ?? [];
      err = result[1];
      if (err) throw err;
    }

    res.json({ success: true, data: queue });
  },
);

export const getCurrentToken = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const { clinicId } = req.params;

    const [current, err] = await QueueService.getCurrentToken(clinicId);
    if (err) throw err;
    res.json({ success: true, data: current });
  },
);

export const callToken = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }, unknown, z.infer<typeof callTokenSchema>>, res: Response) => {
    const { clinicId } = req.params;
    const { queueId } = req.body;

    const [token, err] = await QueueService.callToken(queueId, clinicId);
    if (err) throw err;

    const [queue, queueErr] = await QueueService.getWaitingQueue(clinicId);
    if (!queueErr && queue) {
      notifyQueueUpdated(clinicId, queue);
    }

    if (token) {
      notifyTokenCalled(clinicId, token);
    }

    res.json({ success: true, data: token });
  },
);

export const serveToken = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }, unknown, z.infer<typeof serveTokenSchema>>, res: Response) => {
    const { clinicId } = req.params;
    const { queueId } = req.body;

    const [token, err] = await QueueService.serveToken(queueId, clinicId);
    if (err) throw err;

    const [queue, queueErr] = await QueueService.getWaitingQueue(clinicId);
    if (!queueErr && queue) {
      notifyQueueUpdated(clinicId, queue);
    }

    if (token) {
      notifyTokenServed(clinicId, token);
    }

    res.json({ success: true, data: token });
  },
);

export const skipToken = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }, unknown, z.infer<typeof skipTokenSchema>>, res: Response) => {
    const { clinicId } = req.params;
    const { queueId } = req.body;

    const [token, err] = await QueueService.skipToken(queueId, clinicId);
    if (err) throw err;

    const [queue, queueErr] = await QueueService.getWaitingQueue(clinicId);
    if (!queueErr && queue) {
      notifyQueueUpdated(clinicId, queue);
    }

    if (token) {
      notifyTokenSkipped(clinicId, token);
    }

    res.json({ success: true, data: token });
  },
);

export const reorderQueue = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }, unknown, z.infer<typeof reorderSchema>>, res: Response) => {
    const { clinicId } = req.params;
    const { queueId, newTokenNumber } = req.body;

    const [token, err] = await QueueService.reorderQueue(clinicId, queueId, newTokenNumber);
    if (err) throw err;

    const [queue, queueErr] = await QueueService.getWaitingQueue(clinicId);
    if (!queueErr && queue) {
      notifyQueueUpdated(clinicId, queue);
    }

    if (token) {
      notifyPatientPosition(clinicId, token.patientId, token.tokenNumber);
    }

    res.json({ success: true, data: token });
  },
);

export const getMyPosition = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const { clinicId } = req.params;
    const patientId = req.user.id;

    const [position, err] = await QueueService.getPatientPosition(clinicId, patientId);
    if (err) throw err;
    res.json({ success: true, data: { position } });
  },
);

export const clearServed = asyncHandler(
  async (req: MedplumRequest<{ clinicId: string }>, res: Response) => {
    const { clinicId } = req.params;

    const [count, err] = await QueueService.clearServedTokens(clinicId);
    if (err) throw err;

    const [queue, queueErr] = await QueueService.getWaitingQueue(clinicId);
    if (!queueErr && queue) {
      notifyQueueUpdated(clinicId, queue);
    }

    res.json({ success: true, data: { cleared: count } });
  },
);

export default {
  issueToken,
  getQueue,
  getCurrentToken,
  callToken,
  serveToken,
  skipToken,
  reorderQueue,
  getMyPosition,
  clearServed,
};