import UserRepository from "../../../Repositories/user.repository";
import VerificationCodeRepository from "../../../Repositories/Verification-code.repository";
import AppError from "../../../utils/app-error";
import {
  VERIFICATION_CODE_TYPES,
  hashVerificationCode,
} from "../../../utils/verification-code";

const userRepo = new UserRepository();
const verificationCodeRepo = new VerificationCodeRepository();

const verifyEmailService = async (userId: number, code: string) => {
  const user = await userRepo.findById(userId);
  if (!user || user.deletedAt) {
    throw new AppError("User not found", 404);
  }

  if (user.isEmailVerified) {
    throw new AppError("Email is already verified", 400);
  }

  const hashedCode = hashVerificationCode(code);
  const validCode = await verificationCodeRepo.findValidCode(
    user.id,
    hashedCode,
    VERIFICATION_CODE_TYPES.EMAIL_VERIFICATION,
  );
  if (!validCode) {
    throw new AppError("Invalid or expired verification code", 400);
  }

  const verified = await userRepo.verifyEmailWithCode({
    userId: user.id,
    codeId: validCode.id,
  });
  if (!verified) {
    throw new AppError("Invalid or expired verification code", 400);
  }

  return { message: "Email verified successfully." };
};

export default verifyEmailService;
