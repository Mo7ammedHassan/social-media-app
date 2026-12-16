import { rm } from "node:fs/promises";
import UserRepository from "../../../../Repositories/user.repository";
import AppError from "../../../../utils/app-error";

const userRepo = new UserRepository();

/**
 * Removes the current user's avatar atomically and deletes the old file on disk.
 */
const removeAvatarService = async (userId: number) => {
  const result = await userRepo.removeAvatar(userId);
  if (!result) {
    throw new AppError("User not found", 404);
  }

  if (result.deletedImagePath) {
    await rm(result.deletedImagePath, { force: true });
  }

  return { removed: result.removed };
};

export default removeAvatarService;
