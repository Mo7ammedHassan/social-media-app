import bcrypt from "bcrypt";
import environment from "../../../config/environment";
import UserRepository from "../../../Repositories/user.repository";
import VerificationCodeRepository from "../../../Repositories/Verification-code.repository";
import {
  NotificationActionType,
  NotificationEntityType,
} from "../../../enums/notification.enum";
import AppError from "../../../utils/app-error";
import {
  VERIFICATION_CODE_TYPES,
  hashVerificationCode,
} from "../../../utils/verification-code";
import { notifySafely } from "../../notifications/notify";

const userRepo = new UserRepository();
const verificationCodeRepo = new VerificationCodeRepository();

interface ResetPasswordInput {
  email: string;
  code: string;
  newPassword: string;
}

const resetPasswordService = async ({
  email,
  code,
  newPassword,
}: ResetPasswordInput) => {
  const user = await userRepo.findByEmail(email);
  if (!user || user.deletedAt) {
    throw new AppError("Invalid or expired verification code", 400);
  }

  if (user.isBlocked) {
    throw new AppError(
      "Your account has been blocked. Please contact support.",
      403,
    );
  }

  const hashedCode = hashVerificationCode(code);
  const validCode = await verificationCodeRepo.findValidCode(
    user.id,
    hashedCode,
    VERIFICATION_CODE_TYPES.PASSWORD_RESET,
  );
  if (!validCode) {
    throw new AppError("Invalid or expired verification code", 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, +environment.BCRYPT_SALT);
  const updated = await userRepo.resetPasswordWithCode({
    userId: user.id,
    codeId: validCode.id,
    passwordHash,
  });

  if (!updated) {
    throw new AppError("Invalid or expired verification code", 400);
  }

  await notifySafely({
    recipientId: user.id,
    actorId: user.id,
    actionType: NotificationActionType.PASSWORD_CHANGED,
    entityType: NotificationEntityType.USER,
    entityId: user.id,
    content: "Your password has been reset successfully.",
  });

  return {
    message: "Password has been reset successfully. Please log in again.",
  };
};

export default resetPasswordService;
