import { Response } from "express";

/**
 * In-memory registry of active Server-Sent Events (SSE) connections keyed by userId.
 * A user may have multiple open tabs/devices simultaneously.
 */
class NotificationSseHub {
  private readonly clients = new Map<number, Set<Response>>();

  addClient(userId: number, res: Response) {
    let userClients = this.clients.get(userId);
    if (!userClients) {
      userClients = new Set<Response>();
      this.clients.set(userId, userClients);
    }
    userClients.add(res);
  }

  removeClient(userId: number, res: Response) {
    const userClients = this.clients.get(userId);
    if (!userClients) return;
    userClients.delete(res);
    if (userClients.size === 0) {
      this.clients.delete(userId);
    }
  }

  emitToUser(userId: number, eventName: string, payload: unknown) {
    const userClients = this.clients.get(userId);
    if (!userClients || userClients.size === 0) return;

    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of Array.from(userClients)) {
      try {
        res.write(frame);
      } catch {
        this.removeClient(userId, res);
      }
    }
  }

  getClientCount(userId?: number): number {
    if (userId !== undefined) {
      return this.clients.get(userId)?.size ?? 0;
    }
    let total = 0;
    for (const userClients of this.clients.values()) {
      total += userClients.size;
    }
    return total;
  }

  clear() {
    this.clients.clear();
  }
}

export const sseHub = new NotificationSseHub();

export default sseHub;
