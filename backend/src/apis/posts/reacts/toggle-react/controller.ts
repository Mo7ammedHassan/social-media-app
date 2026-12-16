import { Request, Response } from "express";
import ReactType from "../../../../enums/react-type";
import { catchError } from "../../../../utils/catch-error";
import toggleReactService from "./service";

const actionMessages = {
  added: "Reaction added successfully",
  updated: "Reaction updated successfully",
  removed: "Reaction removed successfully",
} as const;

const toggleReactController = catchError(
  async (req: Request, res: Response) => {
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid post ID is required",
      });
    }

    const { reactType } = (req.body ?? {}) as { reactType: ReactType };
    const result = await toggleReactService({
      currentUserId: req.user.id,
      postId,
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

export default toggleReactController;
