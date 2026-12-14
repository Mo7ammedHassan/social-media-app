import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import removeReactService from "./service";

const removeReactController = catchError(
  async (req: Request, res: Response) => {
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid post ID is required",
      });
    }

    const result = await removeReactService({
      currentUserId: req.user.id,
      postId,
    });

    return res.status(200).json({
      success: true,
      message: result.removed
        ? "Reaction removed successfully"
        : "No reaction to remove",
      data: result,
    });
  },
);

export default removeReactController;
