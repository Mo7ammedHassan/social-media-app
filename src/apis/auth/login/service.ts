import bcrypt from "bcrypt";
import AppError from "../../../utils/app-error";
import createAuthTokens from "../../../utils/auth-tokens";
import hashRefreshToken from "../../../utils/hash-refresh-token";
import UserRepository from "../../../Repositories/user.repository";
import LoginSessionRepository from "../../../Repositories/login-session.repository";
import { notifySafely } from "../../notifications/notify";
import {
  NotificationActionType,
  NotificationEntityType,
} from "../../../enums/notification.enum";

const userRepo = new UserRepository();
const loginSessionRepo = new LoginSessionRepository();
const loginService = async (email: string, password: string) => {
  const user = await userRepo.findByEmail(email);

  if (!user || user.deletedAt) {
    throw new AppError("User not found", 400);
  }

  const isPasswordMatch = await bcrypt.compare(password, user.password);

  if (!isPasswordMatch) {
    throw new AppError("Invalid password", 400);
  }

  if (user.isBlocked) {
    throw new AppError("Your account has been blocked. Please contact support.", 403);
  }

  const { token, refreshToken, expireAt } = await createAuthTokens(user.id);

  const hashedRefreshToken = hashRefreshToken(refreshToken);

  await loginSessionRepo.create({
    refreshToken: hashedRefreshToken,
    expireAt,
    userId: user.id,
  });

  await notifySafely({
    recipientId: user.id,
    actorId: user.id,
    actionType: NotificationActionType.NEW_LOGIN,
    entityType: NotificationEntityType.USER,
    entityId: user.id,
    content: "New login detected on your account.",
  });

  return { token, refreshToken, expireAt, user };
};

export default loginService;
