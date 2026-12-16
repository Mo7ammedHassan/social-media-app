import { rm } from "node:fs/promises";
import UserRepository from "../../../../Repositories/user.repository";
import AppError from "../../../../utils/app-error";
import { createPublicId } from "../../../../utils/create-public-id";

const userRepo = new UserRepository();

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export interface UpdateAvatarInput {
  userId: number;
  file: {
    path: string;
    filename: string;
    mimetype: string;
    size: number;
  };
}

const cleanupUploadedFile = async (filePath?: string | null) => {
  if (!filePath) return;
  await rm(filePath, { force: true });
};

/**
 * Validates and persists a new avatar image atomically, removing any previous
 * avatar file from disk after commit and cleaning up the new file on failure.
 */
const updateAvatarService = async ({ userId, file }: UpdateAvatarInput) => {
  if (!ALLOWED_AVATAR_MIME_TYPES.has(file.mimetype)) {
    await cleanupUploadedFile(file.path);
    throw new AppError(
      "Invalid image format. Allowed formats: JPEG, PNG, WEBP, GIF",
      400,
    );
  }

  if (file.size > MAX_AVATAR_BYTES) {
    await cleanupUploadedFile(file.path);
    throw new AppError("Avatar image size must not exceed 5MB", 400);
  }

  let result;
  try {
    result = await userRepo.updateAvatar({
      userId,
      newImage: {
        publicId: createPublicId(),
        fileName: file.filename,
        filePath: file.path,
      },
    });
  } catch (error) {
    await cleanupUploadedFile(file.path);
    throw error;
  }

  if (!result) {
    await cleanupUploadedFile(file.path);
    throw new AppError("User not found", 404);
  }

  await cleanupUploadedFile(result.deletedImagePath);

  return {
    id: result.image.id,
    publicId: result.image.publicId,
    fileName: result.image.fileName,
    filePath: result.image.filePath,
  };
};

export default updateAvatarService;
