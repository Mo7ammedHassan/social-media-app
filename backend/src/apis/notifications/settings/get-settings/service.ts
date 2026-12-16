import NotificationSettingsRepository from "../../../../Repositories/notification-settings.repository";

const notificationSettingsRepo = new NotificationSettingsRepository();

const getNotificationSettingsService = async (userId: number) => {
  return await notificationSettingsRepo.getOrCreateByUserId(userId);
};

export default getNotificationSettingsService;
