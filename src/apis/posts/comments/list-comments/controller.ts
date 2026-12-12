import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import listCommentsService from "./service";

const listCommentsController = catchError(
  async (req: Request, res: Response) => {
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid post ID is required",
      });
    }

    let limit = 10;
    if (req.query.limit !== undefined) {
      const rawLimit = req.query.limit;
      if (typeof rawLimit !== "string" || rawLimit.trim() === "") {
        return res.status(400).json({
          success: false,
          message: "Limit must be an integer between 1 and 50",
        });
      }
      limit = Number(rawLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        return res.status(400).json({
          success: false,
          message: "Limit must be an integer between 1 and 50",
        });
      }
    }

    let cursor: number | undefined;
    if (req.query.cursor !== undefined) {
      const rawCursor = req.query.cursor;
      if (typeof rawCursor !== "string" || rawCursor.trim() === "") {
        return res.status(400).json({
          success: false,
          message: "A valid cursor is required",
        });
      }
      cursor = Number(rawCursor);
      if (!Number.isInteger(cursor) || cursor <= 0) {
        return res.status(400).json({
          success: false,
          message: "A valid cursor is required",
        });
      }
    }

    const { comments, nextCursor, hasMore } = await listCommentsService({
      currentUserId: req.user.id,
      postId,
      limit,
      cursor,
    });

    return res.status(200).json({
      success: true,
      results: comments.length,
      data: {
        comments,
        nextCursor,
        hasMore,
      },
    });
  },
);

export default listCommentsController;
