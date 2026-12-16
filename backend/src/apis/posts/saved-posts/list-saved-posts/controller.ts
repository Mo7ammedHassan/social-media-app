import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../../utils/pagination";
import listSavedPostsService from "./service";

const listSavedPostsController = catchError(
  async (req: Request, res: Response) => {
    const pagination = parseCursorPaginationQuery(req.query);
    if (!pagination.ok) {
      return res.status(400).json({
        success: false,
        message: pagination.message,
      });
    }
    const { limit, cursor } = pagination;

    const { savedPosts, nextCursor, hasMore } = await listSavedPostsService({
      currentUserId: req.user.id,
      limit,
      cursor,
    });

    return res.status(200).json({
      success: true,
      results: savedPosts.length,
      data: {
        savedPosts,
        nextCursor,
        hasMore,
      },
    });
  },
);

export default listSavedPostsController;
