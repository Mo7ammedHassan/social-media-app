import { Request, Response } from "express";
import ReactType from "../../../../../enums/react-type";
import { catchError } from "../../../../../utils/catch-error";
import toggleCommentReactService from "./service";

const actionMessages = {
  added: "Comment reaction added successfully",
  updated: "Comment reaction updated successfully",
  removed: "Comment reaction removed successfully",
} as const;

const toggleCommentReactController = catchError(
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

    const { reactType } = (req.body ?? {}) as { reactType: ReactType };
    const result = await toggleCommentReactService({
      currentUserId: req.user.id,
      postId,
      commentId,
      reactType,
    });

    const statusCode = result.action === "added" ? 201 : 200;

    return res.status(statusCode).json({
      success: true,
      message: actionMessages[result.action],
      data: result,
    });
  },
);

export default toggleCommentReactController;
