import { Request, Response } from "express";
import ReactType, { isValidReactType } from "../../../../../enums/react-type";
import { catchError } from "../../../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../../../utils/pagination";
import listCommentReactsService from "./service";

const listCommentReactsController = catchError(
  async (req: Request, res: Response) => {
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid post ID is required",
      });
    }

    const commentId = Number(req.params.commentId);
    if (!Number.isInteger(commentId) || commentId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid comment ID is required",
      });
    }

    let reactType: ReactType | undefined;
    if (req.query.reactType !== undefined) {
      const rawType = req.query.reactType;
      if (typeof rawType !== "string") {
        return res.status(400).json({
          success: false,
          message: `reactType must be one of: ${Object.values(ReactType).join(", ")}`,
        });
      }
      const trimmedType = rawType.trim();
      if (trimmedType !== "") {
        if (!isValidReactType(trimmedType)) {
          return res.status(400).json({
            success: false,
            message: `reactType must be one of: ${Object.values(ReactType).join(", ")}`,
          });
        }
        reactType = trimmedType;
      }
    }

    const pagination = parseCursorPaginationQuery(req.query);
    if (!pagination.ok) {
      return res.status(400).json({
        success: false,
        message: pagination.message,
      });
    }
    const { limit, cursor } = pagination;

    const { reacts, counts, myReaction, nextCursor, hasMore } =
      await listCommentReactsService({
        currentUserId: req.user.id,
        postId,
        commentId,
        reactType,
        limit,
        cursor,
      });

    return res.status(200).json({
      success: true,
      results: reacts.length,
      data: {
        reacts,
        counts,
        myReaction,
        nextCursor,
        hasMore,
      },
    });
  },
);

export default listCommentReactsController;
