import bcrypt from "bcrypt";
import environment from "../../../config/environment";
import UserRepository from "../../../Repositories/user.repository";
import {
  NotificationActionType,
  NotificationEntityType,
} from "../../../enums/notification.enum";
import AppError from "../../../utils/app-error";
import { notifySafely } from "../../notifications/notify";

const userRepo = new UserRepository();

const changePasswordService = async (
  userId: number,
  currentPassword: string,
  newPassword: string,
) => {
  const user = await userRepo.findById(userId);
  if (!user || user.deletedAt) {
    throw new AppError("User not found", 404);
  }

  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) {
    throw new AppError("Current password is incorrect", 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, +environment.BCRYPT_SALT);
  await userRepo.updatePasswordAndRevokeSessions(user.id, passwordHash);

  await notifySafely({
    recipientId: user.id,
    actorId: user.id,
    actionType: NotificationActionType.PASSWORD_CHANGED,
    entityType: NotificationEntityType.USER,
    entityId: user.id,
    content: "Your password has been changed.",
  });

  return {
    message: "Password changed successfully. Please log in again.",
  };
};

export default changePasswordService;
