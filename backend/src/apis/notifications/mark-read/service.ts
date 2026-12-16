import NotificationRepository from "../../../Repositories/notification.repository";
import AppError from "../../../utils/app-error";
import { MarkNotificationReadInput } from "./types";

const notificationRepo = new NotificationRepository();

/**
 * Marks a single notification owned by the current user as read.
 */
const markNotificationReadService = async ({
  currentUserId,
  notificationId,
}: MarkNotificationReadInput) => {
  const notification = await notificationRepo.markAsRead(
    notificationId,
    currentUserId,
  );

  if (!notification) {
    throw new AppError("Notification not found", 404);
  }

  return notification;
};

export default markNotificationReadService;
