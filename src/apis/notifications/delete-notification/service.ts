import NotificationRepository from "../../../Repositories/notification.repository";
import AppError from "../../../utils/app-error";
import { DeleteNotificationInput } from "./types";

const notificationRepo = new NotificationRepository();

/**
 * Deletes a notification owned by the current user.
 */
const deleteNotificationService = async ({
  currentUserId,
  notificationId,
}: DeleteNotificationInput) => {
  const result = await notificationRepo.deleteById(
    notificationId,
    currentUserId,
  );

  if (result.count === 0) {
    throw new AppError("Notification not found", 404);
  }

  return { notificationId };
};

export default deleteNotificationService;
