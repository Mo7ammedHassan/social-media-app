import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import removeAvatarService from "./service";

const removeAvatarController = catchError(
  async (req: Request, res: Response) => {
    const result = await removeAvatarService(+req.user.id);

    return res.status(200).json({
      success: true,
      message: result.removed
        ? "Avatar removed successfully"
        : "No avatar to remove",
      data: result,
    });
  },
);

export default removeAvatarController;
