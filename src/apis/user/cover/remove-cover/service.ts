import ProfileRepository from "../../../../Repositories/profile.repository";
import AppError from "../../../../utils/app-error";
import { cleanupUploadedFile } from "../../../../utils/image-upload";

const profileRepo = new ProfileRepository();

/**
 * Removes the current user's profile cover atomically and deletes the old file on disk.
 */
const removeCoverService = async (userId: number) => {
  const result = await profileRepo.removeCover(userId);
  if (!result) {
    throw new AppError("Profile not found", 404);
  }

  await cleanupUploadedFile(result.deletedImagePath);

  return { removed: result.removed };
};

export default removeCoverService;
