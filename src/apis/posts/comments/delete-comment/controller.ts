import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import deleteCommentService from "./service";

const deleteCommentController = catchError(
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

    const data = await deleteCommentService({
      currentUserId: req.user.id,
      postId,
      commentId,
    });

    return res.status(200).json({
      success: true,
      message: "Comment deleted successfully",
      data,
    });
  },
);

export default deleteCommentController;
