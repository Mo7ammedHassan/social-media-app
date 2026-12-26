import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import AppError from "../utils/app-error";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
} from "../utils/image-upload";

const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

// Ensure uploads directory exists on fresh clones
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

const MAX_FILES_PER_REQUEST = 30;
const MAX_FIELD_SIZE_BYTES = 100 * 1024;

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename(_req, file, callback) {
    const safeExt = MIME_TO_EXT[file.mimetype];
    if (!safeExt) {
      callback(
        new AppError(
          "Invalid image format. Allowed formats: JPEG, PNG, WEBP, GIF",
          400,
        ),
        "",
      );
      return;
    }

    // Ignore original filename completely to prevent path traversal and collisions
    const filename = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
    callback(null, filename);
  },
});

const imageFileFilter: multer.Options["fileFilter"] = (
  _req,
  file,
  callback,
) => {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    callback(
      new AppError(
        "Invalid image format. Allowed formats: JPEG, PNG, WEBP, GIF",
        400,
      ),
    );
    return;
  }

  // Reject disguised executables/scripts (e.g. shell.php or xss.svg spoofed as image/jpeg)
  const originalExt = path.extname(file.originalname || "").toLowerCase();
  if (originalExt && !ALLOWED_EXTENSIONS.has(originalExt)) {
    callback(
      new AppError(
        "Invalid image file extension. Allowed: .jpg, .jpeg, .png, .webp, .gif",
        400,
      ),
    );
    return;
  }

  callback(null, true);
};

const upload = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: MAX_FILES_PER_REQUEST,
    fields: 50,
    fieldSize: MAX_FIELD_SIZE_BYTES,
  },
});

export default upload;
