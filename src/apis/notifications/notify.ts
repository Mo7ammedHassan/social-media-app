import GroupRepository from "../../Repositories/group.repository";
import NotificationSettingsRepository, {
  NotificationPreferenceCategory,
  NotificationSettingsFlags,
} from "../../Repositories/notification-settings.repository";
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
const notificationSettingsRepo = new NotificationSettingsRepository();
const groupRepo = new GroupRepository();

export const NOTIFICATION_ACTION_PREFERENCE_MAP: Record<
  NotificationActionType,
  NotificationPreferenceCategory
> = {
  [NotificationActionType.ACCOUNT_WELCOME]: "securityAlerts",
  [NotificationActionType.NEW_LOGIN]: "securityAlerts",
  [NotificationActionType.PASSWORD_RESET_REQUESTED]: "securityAlerts",
  [NotificationActionType.PASSWORD_CHANGED]: "securityAlerts",
  [NotificationActionType.POST_COMMENT]: "comments",
  [NotificationActionType.COMMENT_REPLY]: "comments",
  [NotificationActionType.POST_REACT]: "reacts",
  [NotificationActionType.COMMENT_REACT]: "reacts",
  [NotificationActionType.POST_SHARED]: "shares",
  [NotificationActionType.FRIEND_REQUEST_RECEIVED]: "friendRequests",
  [NotificationActionType.FRIEND_REQUEST_ACCEPTED]: "friendRequests",
  [NotificationActionType.GROUP_JOIN_REQUEST]: "groups",
  [NotificationActionType.GROUP_JOIN_ACCEPTED]: "groups",
  [NotificationActionType.GROUP_POST_PENDING]: "groups",
  [NotificationActionType.GROUP_POST_APPROVED]: "groups",
  [NotificationActionType.GROUP_POST_REJECTED]: "groups",
  [NotificationActionType.GROUP_ROLE_UPDATED]: "groups",
};

/**
 * Evaluates whether a notification should be delivered based on user preferences.
 */
export const isNotificationEnabledForSettings = (
  actionType: NotificationActionType,
  settings?: NotificationSettingsFlags | null,
): boolean => {
  if (!settings) {
    return true;
  }

  if (!settings.inAppEnabled) {
    return false;
  }

  const category = NOTIFICATION_ACTION_PREFERENCE_MAP[actionType];
  return Boolean(settings[category]);
};

/**
 * Persists a notification safely without breaking the primary domain operation,
 * skips self-notifications for non-system actions, respects user preferences,
 * deduplicates reaction spam, and pushes live updates over SSE to connected clients.
 */
export const notifySafely = async (input: CreateNotificationDTO) => {
  if (
    input.recipientId === input.actorId &&
    !SYSTEM_NOTIFICATION_ACTIONS.has(input.actionType)
  ) {
    return null;
  }

  try {
    const settings = await notificationSettingsRepo.findByUserId(
      input.recipientId,
    );
    if (!isNotificationEnabledForSettings(input.actionType, settings)) {
      return null;
    }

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
