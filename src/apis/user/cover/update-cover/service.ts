import ProfileRepository from "../../../../Repositories/profile.repository";
import AppError from "../../../../utils/app-error";
import { createPublicId } from "../../../../utils/create-public-id";
import {
  cleanupUploadedFile,
  validateUploadedImageFile,
} from "../../../../utils/image-upload";

const profileRepo = new ProfileRepository();

export interface UpdateCoverInput {
  userId: number;
  file: {
    path: string;
    filename: string;
    mimetype: string;
    size: number;
  };
}

/**
 * Validates and persists a new profile cover image atomically, removing any
 * previous cover file from disk after commit and cleaning up the new file on error.
 */
const updateCoverService = async ({ userId, file }: UpdateCoverInput) => {
  await validateUploadedImageFile(file, "Cover image");

  let result;
  try {
    result = await profileRepo.updateCover({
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
    throw new AppError("Profile not found", 404);
  }

  await cleanupUploadedFile(result.deletedImagePath);

  return {
    id: result.image.id,
    publicId: result.image.publicId,
    fileName: result.image.fileName,
    filePath: result.image.filePath,
  };
};

export default updateCoverService;
