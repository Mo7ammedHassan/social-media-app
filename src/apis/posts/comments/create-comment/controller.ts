import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import createCommentService from "./service";
import { CreateCommentImageDTO } from "./types";

const cleanupFile = async (file?: Express.Multer.File) => {
  if (!file) return;
  await rm(file.path, { force: true });
};

const createCommentController = catchError(
  async (req: Request, res: Response) => {
    const file = req.file;
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      await cleanupFile(file);
      return res.status(400).json({
        success: false,
        message: "A valid post ID is required",
      });
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const { content } = body;

    if (content !== undefined && content !== null && typeof content !== "string") {
      await cleanupFile(file);
      return res.status(400).json({
        success: false,
        message: "Comment content must be a string",
      });
    }

    const normalizedContent = typeof content === "string" ? content.trim() : "";
    if (normalizedContent.length > 5000) {
      await cleanupFile(file);
      return res.status(400).json({
        success: false,
        message: "Comment content must be at most 5000 characters",
      });
    }

    if (!normalizedContent && !file) {
      return res.status(400).json({
        success: false,
        message: "Comment content or an image is required",
      });
    }

    const image: CreateCommentImageDTO | undefined = file
      ? {
          publicId: `local-${Date.now()}-${randomBytes(8).toString("hex")}`,
          fileName: file.originalname,
          filePath: file.path,
        }
      : undefined;

    const comment = await createCommentService({
      currentUserId: req.user.id,
      postId,
      content: normalizedContent,
      image,
    });

    return res.status(201).json({
      success: true,
      message: "Comment created successfully",
      data: comment,
    });
  },
);

export default createCommentController;
