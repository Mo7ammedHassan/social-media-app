import NotificationRepository from "../../../Repositories/notification.repository";

const notificationRepo = new NotificationRepository();

/**
 * Marks all unread notifications for the current user as read.
 */
const markAllNotificationsReadService = async (currentUserId: number) => {
  const result = await notificationRepo.markAllAsRead(currentUserId);
  return { updatedCount: result.count };
};

export default markAllNotificationsReadService;
