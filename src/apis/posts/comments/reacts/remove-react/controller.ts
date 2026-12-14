import { Request, Response } from "express";
import { catchError } from "../../../../../utils/catch-error";
import removeCommentReactService from "./service";

const removeCommentReactController = catchError(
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

    const result = await removeCommentReactService({
      currentUserId: req.user.id,
      postId,
      commentId,
    });

    return res.status(200).json({
      success: true,
      message: result.removed
        ? "Comment reaction removed successfully"
        : "No reaction to remove",
      data: result,
    });
  },
);

export default removeCommentReactController;
