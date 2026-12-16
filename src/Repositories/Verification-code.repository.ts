import prisma from "../config/prisma-client.config";
import { VerificationCodeType } from "../utils/verification-code";

class VerificationCodeRepository {
  async createCode(
    userId: number,
    code: string,
    type: VerificationCodeType,
    durationInMinutes: number = 15,
  ) {
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + durationInMinutes);

    return await prisma.verificationCode.create({
      data: {
        userId,
        code,
        type,
        expiresAt,
      },
    });
  }

  async replaceCode(
    userId: number,
    hashedCode: string,
    type: VerificationCodeType,
    durationInMinutes: number = 15,
  ) {
    return await prisma.$transaction(async (tx) => {
      await tx.verificationCode.deleteMany({
        where: { userId, type },
      });

      const expiresAt = new Date(Date.now() + durationInMinutes * 60 * 1000);
      return await tx.verificationCode.create({
        data: {
          userId,
          code: hashedCode,
          type,
          expiresAt,
        },
      });
    });
  }

  async findValidCode(userId: number, code: string, type: string) {
    return await prisma.verificationCode.findFirst({
      where: {
        userId,
        code,
        type,
        expiresAt: {
          gt: new Date(), // لازم وقت الانتهاء يكون أكبر من الوقت الحالي
        },
      },
    });
  }

  async deleteUserCodes(userId: number, type: string) {
    return await prisma.verificationCode.deleteMany({
      where: { userId, type },
    });
  }
}

export default VerificationCodeRepository;
