import prisma from "../config/prisma-client.config";

export type NotificationPreferenceCategory =
  | "comments"
  | "reacts"
  | "shares"
  | "friendRequests"
  | "groups"
  | "securityAlerts";

export interface NotificationSettingsFlags {
  inAppEnabled: boolean;
  comments: boolean;
  reacts: boolean;
  shares: boolean;
  friendRequests: boolean;
  groups: boolean;
  securityAlerts: boolean;
}

export type NotificationSettingsUpdateDTO = Partial<NotificationSettingsFlags>;

export const DEFAULT_NOTIFICATION_SETTINGS: Readonly<NotificationSettingsFlags> =
  {
    inAppEnabled: true,
    comments: true,
    reacts: true,
    shares: true,
    friendRequests: true,
    groups: true,
    securityAlerts: true,
  };

export class NotificationSettingsRepository {
  /**
   * Returns stored preferences for a user or null when none exist (or in minimal test mocks).
   */
  async findByUserId(userId: number) {
    if (!prisma.notificationSettings) {
      return null;
    }

    return await prisma.notificationSettings.findUnique({
      where: { userId },
    });
  }

  /**
   * Returns existing settings or lazily initializes defaults for the user.
   */
  async getOrCreateByUserId(userId: number) {
    return await prisma.notificationSettings.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  /**
   * Updates partial notification preferences for a user, creating the row if missing.
   */
  async upsertByUserId(userId: number, data: NotificationSettingsUpdateDTO) {
    return await prisma.notificationSettings.upsert({
      where: { userId },
      update: data,
      create: {
        userId,
        ...data,
      },
    });
  }

  /**
   * Restores all notification preferences back to default enabled state.
   */
  async resetToDefaults(userId: number) {
    return await prisma.notificationSettings.upsert({
      where: { userId },
      update: { ...DEFAULT_NOTIFICATION_SETTINGS },
      create: {
        userId,
        ...DEFAULT_NOTIFICATION_SETTINGS,
      },
    });
  }
}

export default NotificationSettingsRepository;
