import NotificationSettingsRepository from "../../../../Repositories/notification-settings.repository";

const notificationSettingsRepo = new NotificationSettingsRepository();

const resetNotificationSettingsService = async (userId: number) => {
  return await notificationSettingsRepo.resetToDefaults(userId);
};

export default resetNotificationSettingsService;
