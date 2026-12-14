import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../../utils/pagination";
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

    const pagination = parseCursorPaginationQuery(req.query);
    if (!pagination.ok) {
      return res.status(400).json({
        success: false,
        message: pagination.message,
      });
    }
    const { limit, cursor } = pagination;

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
