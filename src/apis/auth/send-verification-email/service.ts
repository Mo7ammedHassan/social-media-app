import UserRepository from "../../../Repositories/user.repository";
import VerificationCodeRepository from "../../../Repositories/Verification-code.repository";
import AppError from "../../../utils/app-error";
import { emailSender } from "../../../utils/email-sender";
import {
  VERIFICATION_CODE_TYPES,
  generateVerificationCode,
  hashVerificationCode,
} from "../../../utils/verification-code";

const userRepo = new UserRepository();
const verificationCodeRepo = new VerificationCodeRepository();

const sendVerificationEmailService = async (userId: number) => {
  const user = await userRepo.findById(userId);
  if (!user || user.deletedAt) {
    throw new AppError("User not found", 404);
  }

  if (user.isEmailVerified) {
    throw new AppError("Email is already verified", 400);
  }

  const code = generateVerificationCode();
  const hashedCode = hashVerificationCode(code);

  await verificationCodeRepo.replaceCode(
    user.id,
    hashedCode,
    VERIFICATION_CODE_TYPES.EMAIL_VERIFICATION,
    15,
  );

  await emailSender.sendEmail({
    to: user.email,
    subject: "Verify Your Email",
    text: `Your email verification code is: ${code}. It expires in 15 minutes.`,
    html: `<div style="font-family: Arial, sans-serif; line-height: 1.6;">
      <h2>Verify Your Email</h2>
      <p>Use the verification code below to confirm your email address. It expires in 15 minutes.</p>
      <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${code}</p>
    </div>`,
  });

  return { message: "Verification code sent to your email." };
};

export default sendVerificationEmailService;
