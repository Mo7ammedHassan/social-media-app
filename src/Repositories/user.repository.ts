import type { Prisma } from "../../generated/prisma/client";
import prisma from "../config/prisma-client.config";
import {
  VERIFICATION_CODE_TYPES,
  VerificationCodeType,
} from "../utils/verification-code";

class UserRepository {
  async findByEmail(email: string) {
    return await prisma.user.findUnique({
      where: { email },
    });
  }

  async findById(id: number) {
    return await prisma.user.findUnique({
      where: { id },
    });
  }

  async findByPublicId(publicId: string) {
    return await prisma.user.findUnique({
      where: { publicId },
    });
  }

  async findByUsername(username: string) {
    return await prisma.user.findUnique({
      where: { username },
      include: {profile: true, image: { select: { filePath: true } } },
    });
  }

  async updateById(
    id: number,
    data: {
      isBlocked?: boolean;
      name?: string;
      imageId?: number;
      isEmailVerified?: boolean;
    },
  ) {
    return await prisma.user.update({
      where: { id },
      data: {
        isBlocked: data.isBlocked,
        name: data.name,
        imageId: data.imageId,
        isEmailVerified: data.isEmailVerified,
      },
    });
  }

  async softDeleteById(id: number) {
    const updateData: any = { deletedAt: new Date() };
    return await prisma.user.update({
      where: { id },
      // cast to any because the generated Prisma types for UserUpdateInput
      // may not include deletedAt depending on the schema (soft-delete field)
      data: updateData,
    });
  }

  // اسرع في التحقق
  async existsByEmail(email: string): Promise<boolean> {
    const count = await prisma.user.count({
      where: { email },
    });
    return count > 0;
  }

  async publicIdExists(publicId: string): Promise<boolean> {
    const count = await prisma.user.count({
      where: { publicId },
    });
    return count > 0;
  }

  async createUser(data: {
    email: string;
    passwordHash: string;
    name: string;
    publicId: string;
    username: string;
  }) {
    return await prisma.user.create({
      data: {
        email: data.email,
        password: data.passwordHash,
        name: data.name,
        publicId: data.publicId,
        username: data.username,
      },
    });
  }

  async findAccountSummaryById(id: number) {
    return await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        publicId: true,
        username: true,
        name: true,
        email: true,
        role: true,
        isEmailVerified: true,
        createdAt: true,
        updatedAt: true,
        image: { select: { filePath: true } },
      },
    });
  }

  async updatePasswordAndRevokeSessions(userId: number, passwordHash: string) {
    return await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { password: passwordHash },
      });
      await tx.loginSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  private async consumeVerificationCode(
    tx: Prisma.TransactionClient,
    userId: number,
    codeId: number,
    type: VerificationCodeType,
    now: Date,
  ): Promise<boolean> {
    const consumed = await tx.verificationCode.deleteMany({
      where: {
        id: codeId,
        userId,
        type,
        expiresAt: { gt: now },
      },
    });
    if (consumed.count === 0) {
      return false;
    }

    await tx.verificationCode.deleteMany({
      where: { userId, type },
    });
    return true;
  }

  async resetPasswordWithCode(data: {
    userId: number;
    codeId: number;
    passwordHash: string;
  }): Promise<boolean> {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const consumed = await this.consumeVerificationCode(
        tx,
        data.userId,
        data.codeId,
        VERIFICATION_CODE_TYPES.PASSWORD_RESET,
        now,
      );
      if (!consumed) {
        return false;
      }

      await tx.user.update({
        where: { id: data.userId },
        data: { password: data.passwordHash },
      });
      await tx.loginSession.updateMany({
        where: { userId: data.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      return true;
    });
  }

  async verifyEmailWithCode(data: {
    userId: number;
    codeId: number;
  }): Promise<boolean> {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const consumed = await this.consumeVerificationCode(
        tx,
        data.userId,
        data.codeId,
        VERIFICATION_CODE_TYPES.EMAIL_VERIFICATION,
        now,
      );
      if (!consumed) {
        return false;
      }

      await tx.user.update({
        where: { id: data.userId },
        data: { isEmailVerified: true },
      });
      return true;
    });
  }
}

export default UserRepository;
