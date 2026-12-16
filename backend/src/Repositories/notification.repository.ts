import type { Prisma } from "../../generated/prisma/client";
import prisma from "../config/prisma-client.config";
import {
  NotificationActionType,
  NotificationEntityType,
} from "../enums/notification.enum";
import { publicAuthorSelect } from "./post.repository";

export const notificationInclude = {
  actor: { select: publicAuthorSelect },
} as const;

export interface CreateNotificationDTO {
  recipientId: number;
  actorId: number;
  actionType: NotificationActionType;
  entityType: NotificationEntityType;
  entityId: number;
  content?: string | null;
}

export class NotificationRepository {
  /**
   * Creates a new notification record with safe public actor projection.
   */
  async create(data: CreateNotificationDTO) {
    return await prisma.notifications.create({
      data: {
        recipientId: data.recipientId,
        actorId: data.actorId,
        actionType: data.actionType,
        entityType: data.entityType,
        entityId: data.entityId,
        content: data.content ?? null,
      },
      include: notificationInclude,
    });
  }

  /**
   * Prevents reaction notification spam by updating an existing notification
   * matching (recipientId, actorId, actionType, entityType, entityId) in place,
   * or creating one if none exists yet.
   */
  async upsertDeduplicated(data: CreateNotificationDTO) {
    const existing = await prisma.notifications.findFirst({
      where: {
        recipientId: data.recipientId,
        actorId: data.actorId,
        actionType: data.actionType,
        entityType: data.entityType,
        entityId: data.entityId,
      },
      orderBy: { id: "desc" },
    });

    if (existing) {
      const updated = await prisma.notifications.update({
        where: { id: existing.id },
        data: {
          content: data.content !== undefined ? data.content : existing.content,
        },
        include: notificationInclude,
      });

      return { notification: updated, created: false };
    }

    const created = await this.create(data);
    return { notification: created, created: true };
  }

  /**
   * Lists notifications for a recipient ordered newest-first with keyset cursor pagination
   * and returns the current unread count.
   */
  async listByRecipient(data: {
    recipientId: number;
    isRead?: boolean;
    limit: number;
    cursor?: number;
  }) {
    const baseWhere: Prisma.NotificationsWhereInput = {
      recipientId: data.recipientId,
      ...(data.isRead !== undefined ? { isRead: data.isRead } : {}),
    };

    let cursorFilter: Prisma.NotificationsWhereInput | undefined;
    if (data.cursor !== undefined) {
      const cursorRow = await prisma.notifications.findFirst({
        where: {
          ...baseWhere,
          id: data.cursor,
        },
        select: {
          id: true,
          createdAt: true,
        },
      });

      if (!cursorRow) {
        return null;
      }

      cursorFilter = {
        OR: [
          { createdAt: { lt: cursorRow.createdAt } },
          { createdAt: cursorRow.createdAt, id: { lt: cursorRow.id } },
        ],
      };
    }

    const [items, unreadCount] = await Promise.all([
      prisma.notifications.findMany({
        where: {
          ...baseWhere,
          ...(cursorFilter ?? {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: data.limit + 1,
        include: notificationInclude,
      }),
      this.countUnread(data.recipientId),
    ]);

    const hasMore = items.length > data.limit;
    const notifications = hasMore ? items.slice(0, data.limit) : items;
    const nextCursor = hasMore
      ? notifications[notifications.length - 1].id
      : null;

    return {
      notifications,
      unreadCount,
      nextCursor,
      hasMore,
    };
  }

  /**
   * Counts unread notifications for a user.
   */
  async countUnread(recipientId: number) {
    return await prisma.notifications.count({
      where: {
        recipientId,
        isRead: false,
      },
    });
  }

  /**
   * Marks a single notification belonging to recipientId as read (idempotent).
   */
  async markAsRead(notificationId: number, recipientId: number) {
    const existing = await prisma.notifications.findFirst({
      where: {
        id: notificationId,
        recipientId,
      },
      include: notificationInclude,
    });

    if (!existing) {
      return null;
    }

    if (existing.isRead) {
      return existing;
    }

    return await prisma.notifications.update({
      where: { id: notificationId },
      data: { isRead: true },
      include: notificationInclude,
    });
  }

  /**
   * Marks all unread notifications for recipientId as read.
   */
  async markAllAsRead(recipientId: number) {
    return await prisma.notifications.updateMany({
      where: {
        recipientId,
        isRead: false,
      },
      data: {
        isRead: true,
      },
    });
  }

  /**
   * Deletes a single notification owned by recipientId.
   */
  async deleteById(notificationId: number, recipientId: number) {
    return await prisma.notifications.deleteMany({
      where: {
        id: notificationId,
        recipientId,
      },
    });
  }
}

export default NotificationRepository;
