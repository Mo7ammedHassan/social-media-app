import type { Prisma } from "../../generated/prisma/client";
import updateProfileData from "../apis/user/profile/update-data/types";
import prisma from "../config/prisma-client.config";

export class ProfileRepository {
  async createProfileForUser(userId: number, dateOfBirth: Date, bio?: string) {
    return await prisma.profile.create({
      data: {
        userId: userId,
        dateOfBirth: dateOfBirth,
        bio: bio || "Hello, I'm new to Facebook",
      },
    });
  }

  async findProfileByUserId(userId: number) {
    return await prisma.profile.findUnique({
      where: { userId: userId },
      include: {
        cover: {
          select: {
            id: true,
            publicId: true,
            fileName: true,
            filePath: true,
          },
        },
      },
    });
  }

  async updateProfile(userId: number, data: updateProfileData) {
    return await prisma.profile.update({
      where: { userId },
      data,
    });
  }

  private async findActiveProfileCover(
    tx: Prisma.TransactionClient,
    userId: number,
  ) {
    return await tx.profile.findUnique({
      where: { userId },
      select: {
        id: true,
        userId: true,
        coverId: true,
        cover: { select: { id: true, filePath: true } },
        user: { select: { deletedAt: true } },
      },
    });
  }

  async updateCover(data: {
    userId: number;
    newImage: { publicId: string; fileName: string; filePath: string };
  }) {
    return await prisma.$transaction(async (tx) => {
      const existingProfile = await this.findActiveProfileCover(tx, data.userId);
      if (!existingProfile || existingProfile.user.deletedAt) {
        return null;
      }

      const createdImage = await tx.image.create({
        data: {
          publicId: data.newImage.publicId,
          fileName: data.newImage.fileName,
          filePath: data.newImage.filePath,
        },
      });

      await tx.profile.update({
        where: { userId: data.userId },
        data: { coverId: createdImage.id },
      });

      if (existingProfile.coverId !== null) {
        await tx.image.deleteMany({
          where: { id: existingProfile.coverId },
        });
      }

      return {
        image: createdImage,
        deletedImagePath: existingProfile.cover?.filePath ?? null,
      };
    });
  }

  async removeCover(userId: number) {
    return await prisma.$transaction(async (tx) => {
      const existingProfile = await this.findActiveProfileCover(tx, userId);
      if (!existingProfile || existingProfile.user.deletedAt) {
        return null;
      }

      if (existingProfile.coverId === null) {
        return { removed: false as const, deletedImagePath: null };
      }

      await tx.profile.update({
        where: { userId },
        data: { coverId: null },
      });

      await tx.image.deleteMany({
        where: { id: existingProfile.coverId },
      });

      return {
        removed: true as const,
        deletedImagePath: existingProfile.cover?.filePath ?? null,
      };
    });
  }
}

export default ProfileRepository;
