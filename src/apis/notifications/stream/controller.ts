import { Request, Response } from "express";
import NotificationRepository from "../../../Repositories/notification.repository";
import sseHub from "../sse-hub";

const notificationRepo = new NotificationRepository();

/**
 * Opens an SSE (Server-Sent Events) stream for the authenticated user,
 * sends the initial unread count, keeps the connection alive with heartbeats,
 * and cleans up on client disconnect.
 */
const streamNotificationsController = async (req: Request, res: Response) => {
  const userId = req.user.id;

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let unreadCount = 0;
  try {
    unreadCount = await notificationRepo.countUnread(userId);
  } catch {
    unreadCount = 0;
  }

  sseHub.addClient(userId, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ unreadCount })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(": keep-alive\n\n");
    } catch {
      clearInterval(heartbeat);
      sseHub.removeClient(userId, res);
    }
  }, 25000);
  heartbeat.unref?.();

  req.on("close", () => {
    clearInterval(heartbeat);
    sseHub.removeClient(userId, res);
  });
};

export default streamNotificationsController;
