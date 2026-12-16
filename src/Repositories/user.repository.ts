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
      include: {
        profile: {
          include: {
            cover: { select: { filePath: true } },
          },
        },
        image: { select: { filePath: true } },
      },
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

  async updateAccountName(userId: number, name: string) {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { id: true },
      });
      if (!existing) {
        return null;
      }

      return await tx.user.update({
        where: { id: userId },
        data: { name },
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
    });
  }

  private async findActiveUserImage(tx: Prisma.TransactionClient, userId: number) {
    return await tx.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        imageId: true,
        image: { select: { id: true, filePath: true } },
      },
    });
  }

  async updateAvatar(data: {
    userId: number;
    newImage: { publicId: string; fileName: string; filePath: string };
  }) {
    return await prisma.$transaction(async (tx) => {
      const existingUser = await this.findActiveUserImage(tx, data.userId);
      if (!existingUser) {
        return null;
      }

      const createdImage = await tx.image.create({
        data: {
          publicId: data.newImage.publicId,
          fileName: data.newImage.fileName,
          filePath: data.newImage.filePath,
        },
      });

      await tx.user.update({
        where: { id: data.userId },
        data: { imageId: createdImage.id },
      });

      if (existingUser.imageId !== null) {
        await tx.image.deleteMany({
          where: { id: existingUser.imageId },
        });
      }

      return {
        image: createdImage,
        deletedImagePath: existingUser.image?.filePath ?? null,
      };
    });
  }

  async removeAvatar(userId: number) {
    return await prisma.$transaction(async (tx) => {
      const existingUser = await this.findActiveUserImage(tx, userId);
      if (!existingUser) {
        return null;
      }

      if (existingUser.imageId === null) {
        return { removed: false as const, deletedImagePath: null };
      }

      await tx.user.update({
        where: { id: userId },
        data: { imageId: null },
      });

      await tx.image.deleteMany({
        where: { id: existingUser.imageId },
      });

      return {
        removed: true as const,
        deletedImagePath: existingUser.image?.filePath ?? null,
      };
    });
  }

  async searchUsers(params: {
    currentUserId: number;
    query: string;
    limit: number;
    cursor?: number;
  }) {
    return await prisma.user.findMany({
      where: {
        deletedAt: null,
        isBlocked: false,
        id: { not: params.currentUserId },
        OR: [
          { name: { contains: params.query, mode: "insensitive" } },
          { username: { contains: params.query, mode: "insensitive" } },
          { email: { equals: params.query.toLowerCase() } },
        ],
      },
      select: {
        id: true,
        publicId: true,
        username: true,
        name: true,
        image: { select: { filePath: true } },
        profile: { select: { isPrivate: true } },
      },
      orderBy: [{ id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    });
  }

  async softDeleteAccountAndRevokeSessions(userId: number): Promise<boolean> {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.user.updateMany({
        where: { id: userId, deletedAt: null },
        data: { deletedAt: now },
      });

      if (updated.count === 0) {
        return false;
      }

      await tx.loginSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.verificationCode.deleteMany({
        where: { userId },
      });

      return true;
    });
  }
}

export default UserRepository;
