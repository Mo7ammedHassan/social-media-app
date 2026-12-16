import UserRepository from "../../../Repositories/user.repository";
import VerificationCodeRepository from "../../../Repositories/Verification-code.repository";
import {
  NotificationActionType,
  NotificationEntityType,
} from "../../../enums/notification.enum";
import { emailSender } from "../../../utils/email-sender";
import {
  VERIFICATION_CODE_TYPES,
  generateVerificationCode,
  hashVerificationCode,
} from "../../../utils/verification-code";
import { notifySafely } from "../../notifications/notify";

const userRepo = new UserRepository();
const verificationCodeRepo = new VerificationCodeRepository();

const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "If an account with that email exists, a password reset code has been sent.";

const forgotPasswordService = async (email: string) => {
  const user = await userRepo.findByEmail(email);

  if (!user || user.deletedAt || user.isBlocked) {
    return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
  }

  const code = generateVerificationCode();
  const hashedCode = hashVerificationCode(code);

  await verificationCodeRepo.replaceCode(
    user.id,
    hashedCode,
    VERIFICATION_CODE_TYPES.PASSWORD_RESET,
    15,
  );

  await emailSender.sendEmail({
    to: user.email,
    subject: "Password Reset Code",
    text: `Your password reset code is: ${code}. It expires in 15 minutes.`,
    html: `<div style="font-family: Arial, sans-serif; line-height: 1.6;">
      <h2>Password Reset Request</h2>
      <p>Use the verification code below to reset your password. It expires in 15 minutes.</p>
      <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${code}</p>
      <p>If you did not request a password reset, you can safely ignore this email.</p>
    </div>`,
  });

  await notifySafely({
    recipientId: user.id,
    actorId: user.id,
    actionType: NotificationActionType.PASSWORD_RESET_REQUESTED,
    entityType: NotificationEntityType.USER,
    entityId: user.id,
    content: "A password reset code was requested for your account.",
  });

  return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
};

export default forgotPasswordService;
