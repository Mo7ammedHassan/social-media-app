import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../../utils/pagination";
import listRepliesService from "./service";

const listRepliesController = catchError(
  async (req: Request, res: Response) => {
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid post ID is required",
      });
    }

    const parentCommentId = Number(req.params.commentId);
    if (!Number.isInteger(parentCommentId) || parentCommentId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid comment ID is required",
      });
    }

    const pagination = parseCursorPaginationQuery(req.query);
    if (!pagination.ok) {
      return res.status(400).json({
        success: false,
        message: pagination.message,
      });
    }
    const { limit, cursor } = pagination;

    const { replies, nextCursor, hasMore } = await listRepliesService({
      currentUserId: req.user.id,
      postId,
      parentCommentId,
      limit,
      cursor,
    });

    return res.status(200).json({
      success: true,
      results: replies.length,
      data: {
        replies,
        nextCursor,
        hasMore,
      },
    });
  },
);

export default listRepliesController;
