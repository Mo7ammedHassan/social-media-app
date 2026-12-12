import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import { CreateCommentImageDTO } from "../create-comment/types";
import updateCommentService from "./service";

const cleanupFile = async (file?: Express.Multer.File) => {
  if (!file) return;
  await rm(file.path, { force: true });
};

const parseOptionalBoolean = (value: unknown): boolean | undefined | null => {
  if (value === undefined || value === "") {
    return undefined;
  }
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return null;
};

const updateCommentController = catchError(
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

    const commentId = Number(req.params.commentId);
    if (!Number.isInteger(commentId) || commentId <= 0) {
      await cleanupFile(file);
      return res.status(400).json({
        success: false,
        message: "A valid comment ID is required",
      });
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawContent = body.content;

    if (rawContent !== undefined && typeof rawContent !== "string") {
      await cleanupFile(file);
      return res.status(400).json({
        success: false,
        message: "Comment content must be a string",
      });
    }

    const content =
      typeof rawContent === "string" ? rawContent.trim() : undefined;
    if (content !== undefined && content.length > 5000) {
      await cleanupFile(file);
      return res.status(400).json({
        success: false,
        message: "Comment content must be at most 5000 characters",
      });
    }

    const removeImage = parseOptionalBoolean(body.removeImage);
    if (removeImage === null) {
      await cleanupFile(file);
      return res.status(400).json({
        success: false,
        message: "removeImage must be a boolean",
      });
    }

    if (removeImage === true && file) {
      await cleanupFile(file);
      return res.status(400).json({
        success: false,
        message: "Cannot remove image and upload a new image at the same time",
      });
    }

    if (content === undefined && removeImage !== true && !file) {
      return res.status(400).json({
        success: false,
        message: "Comment content, image, or removeImage is required",
      });
    }

    const newImage: CreateCommentImageDTO | undefined = file
      ? {
          publicId: `local-${Date.now()}-${randomBytes(8).toString("hex")}`,
          fileName: file.originalname,
          filePath: file.path,
        }
      : undefined;

    const updatedComment = await updateCommentService({
      currentUserId: req.user.id,
      postId,
      commentId,
      content,
      newImage,
      removeImage,
    });

    return res.status(200).json({
      success: true,
      message: "Comment updated successfully",
      data: updatedComment,
    });
  },
);

export default updateCommentController;
