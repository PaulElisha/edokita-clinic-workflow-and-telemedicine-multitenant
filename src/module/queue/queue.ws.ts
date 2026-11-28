/** @format */

import { WebSocketServer, WebSocket } from "ws";
import type { IncomingMessage } from "http";
import { parse } from "url";
import { verifyJwt } from "@auth/jwt.ts";
import type { JwtPayload } from "@auth/jwt.ts";
import { QueueService } from "@module/queue/queue.service.ts";
import type { QueueEntry } from "@module/queue/queue.service.ts";

interface QueueMessage {
  type: "queue_updated" | "token_called" | "token_served" | "token_skipped" | "current_token" | "position_update";
  payload: QueueEntry | QueueEntry[] | { tokenNumber: number } | { position: number };
}

interface ClientConnection {
  ws: WebSocket;
  clinicId: string;
  patientId?: string;
  userType: "staff" | "patient";
}

const clients = new Map<string, Set<ClientConnection>>();

function getClinicClients(clinicId: string): Set<ClientConnection> {
  if (!clients.has(clinicId)) {
    clients.set(clinicId, new Set());
  }
  return clients.get(clinicId)!;
}

function broadcast(clinicId: string, message: QueueMessage, exclude?: ClientConnection): void {
  const clinicClients = getClinicClients(clinicId);
  const data = JSON.stringify(message);
  for (const client of clinicClients) {
    if (client !== exclude && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

function broadcastToPatient(clinicId: string, patientId: string, message: QueueMessage): void {
  const clinicClients = getClinicClients(clinicId);
  const data = JSON.stringify(message);
  for (const client of clinicClients) {
    if (client.patientId === patientId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

export function createQueueWebSocketServer(server: any): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", async (request: IncomingMessage, socket: any, head: Buffer) => {
    const { pathname, query } = parse(request.url || "", true);
    if (pathname !== "/ws/queue") {
      socket.destroy();
      return;
    }

    const token = query.token as string;
    if (!token) {
      socket.destroy();
      return;
    }

    let payload: JwtPayload;
    try {
      payload = await verifyJwt(token);
    } catch {
      socket.destroy();
      return;
    }

    const clinicId = query.clinicId as string;
    if (!clinicId) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request, { payload, clinicId });
    });
  });

  wss.on("connection", (ws: WebSocket, request: IncomingMessage, context: { payload: JwtPayload; clinicId: string }) => {
    const { payload, clinicId } = context;
    const userType = payload.accountType === "staff" ? "staff" : "patient";
    const patientId = userType === "patient" ? payload.userId : undefined;

    const client: ClientConnection = { ws, clinicId, patientId, userType };
    getClinicClients(clinicId).add(client);

    // Send current queue state on connect
    QueueService.getWaitingQueue(clinicId).then(([queue, err]) => {
      if (!err && queue) {
        ws.send(JSON.stringify({ type: "queue_updated", payload: queue }));
      }
    });

    QueueService.getCurrentToken(clinicId).then(([current, err]) => {
      if (!err && current) {
        ws.send(JSON.stringify({ type: "current_token", payload: current }));
      }
    });

    if (patientId) {
      QueueService.getPatientPosition(clinicId, patientId).then(([position, err]) => {
        if (!err && position !== null) {
          ws.send(JSON.stringify({ type: "position_update", payload: { position } }));
        }
      });
    }

    ws.on("close", () => {
      getClinicClients(clinicId).delete(client);
    });

    ws.on("error", () => {
      getClinicClients(clinicId).delete(client);
    });
  });

  // Export broadcast functions for use in queue service
  (globalThis as any).__queueBroadcast = { broadcast, broadcastToPatient };

  return wss;
}

export function notifyQueueUpdated(clinicId: string, queue: QueueEntry[]): void {
  broadcast(clinicId, { type: "queue_updated", payload: queue });
}

export function notifyTokenCalled(clinicId: string, token: QueueEntry): void {
  broadcast(clinicId, { type: "token_called", payload: token });
  broadcast(clinicId, { type: "current_token", payload: token });
}

export function notifyTokenServed(clinicId: string, token: QueueEntry): void {
  broadcast(clinicId, { type: "token_served", payload: token });
}

export function notifyTokenSkipped(clinicId: string, token: QueueEntry): void {
  broadcast(clinicId, { type: "token_skipped", payload: token });
}

export function notifyPatientPosition(clinicId: string, patientId: string, position: number): void {
  broadcastToPatient(clinicId, patientId, { type: "position_update", payload: { position } });
}