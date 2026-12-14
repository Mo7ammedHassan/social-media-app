import NotificationRepository from "../../../Repositories/notification.repository";
import AppError from "../../../utils/app-error";
import { ListNotificationsInput } from "./types";

const notificationRepo = new NotificationRepository();

/**
 * Lists notifications for the current user ordered newest-first with cursor pagination.
 */
const listNotificationsService = async ({
  currentUserId,
  isRead,
  limit,
  cursor,
}: ListNotificationsInput) => {
  const result = await notificationRepo.listByRecipient({
    recipientId: currentUserId,
    isRead,
    limit,
    cursor,
  });

  if (!result) {
    throw new AppError("Invalid cursor", 400);
  }

  return result;
};

export default listNotificationsService;
