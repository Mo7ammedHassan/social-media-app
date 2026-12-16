import NotificationSettingsRepository, {
  NotificationSettingsUpdateDTO,
} from "../../../../Repositories/notification-settings.repository";

const notificationSettingsRepo = new NotificationSettingsRepository();

const updateNotificationSettingsService = async (
  userId: number,
  data: NotificationSettingsUpdateDTO,
) => {
  return await notificationSettingsRepo.upsertByUserId(userId, data);
};

export default updateNotificationSettingsService;
