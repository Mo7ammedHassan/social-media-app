import { rm } from "node:fs/promises";
import AppError from "./app-error";

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const cleanupUploadedFile = async (
  filePath?: string | null,
): Promise<void> => {
  if (!filePath) return;
  await rm(filePath, { force: true });
};

/**
 * Validates uploaded image MIME type and byte size, removing the temp file on failure.
 */
export const validateUploadedImageFile = async (
  file: { path: string; mimetype: string; size: number },
  label = "Image",
): Promise<void> => {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    await cleanupUploadedFile(file.path);
    throw new AppError(
      "Invalid image format. Allowed formats: JPEG, PNG, WEBP, GIF",
      400,
    );
  }

  if (file.size > MAX_IMAGE_BYTES) {
    await cleanupUploadedFile(file.path);
    throw new AppError(`${label} size must not exceed 5MB`, 400);
  }
};
