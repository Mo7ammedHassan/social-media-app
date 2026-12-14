import GroupRepository from "../../Repositories/group.repository";
import NotificationRepository, {
  CreateNotificationDTO,
} from "../../Repositories/notification.repository";
import {
  DEDUPLICATED_NOTIFICATION_ACTIONS,
  NotificationActionType,
  NotificationEntityType,
  SYSTEM_NOTIFICATION_ACTIONS,
} from "../../enums/notification.enum";
import sseHub from "./sse-hub";

const notificationRepo = new NotificationRepository();
const groupRepo = new GroupRepository();

/**
 * Persists a notification safely without breaking the primary domain operation,
 * skips self-notifications for non-system actions, deduplicates reaction spam,
 * and pushes live updates over SSE to connected clients.
 */
export const notifySafely = async (input: CreateNotificationDTO) => {
  if (
    input.recipientId === input.actorId &&
    !SYSTEM_NOTIFICATION_ACTIONS.has(input.actionType)
  ) {
    return null;
  }

  try {
    if (DEDUPLICATED_NOTIFICATION_ACTIONS.has(input.actionType)) {
      const { notification, created } =
        await notificationRepo.upsertDeduplicated(input);
      if (created) {
        sseHub.emitToUser(input.recipientId, "notification", notification);
      }
      return notification;
    }

    const notification = await notificationRepo.create(input);
    sseHub.emitToUser(input.recipientId, "notification", notification);
    return notification;
  } catch {
    return null;
  }
};

/**
 * Notifies all active group owners and admins (excluding the actor) safely.
 */
export const notifyGroupModeratorsSafely = async (input: {
  groupId: number;
  actorId: number;
  actionType: NotificationActionType;
  entityType: NotificationEntityType;
  entityId: number;
  content?: string | null;
}) => {
  try {
    const moderatorIds = await groupRepo.getGroupModeratorIds(input.groupId);
    const recipients = moderatorIds.filter((id) => id !== input.actorId);
    if (recipients.length === 0) return [];

    return await Promise.all(
      recipients.map((recipientId) =>
        notifySafely({
          recipientId,
          actorId: input.actorId,
          actionType: input.actionType,
          entityType: input.entityType,
          entityId: input.entityId,
          content: input.content,
        }),
      ),
    );
  } catch {
    return [];
  }
};
