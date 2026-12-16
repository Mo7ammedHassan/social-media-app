import { Request, Response } from "express";
import AppError from "../../../../utils/app-error";
import { catchError } from "../../../../utils/catch-error";
import updateAvatarService from "./service";

const updateAvatarController = catchError(
  async (req: Request, res: Response) => {
    if (!req.file) {
      throw new AppError("Avatar image is required", 400);
    }

    const image = await updateAvatarService({
      userId: +req.user.id,
      file: req.file,
    });

    return res.status(200).json({
      success: true,
      message: "Avatar updated successfully",
      data: { image },
    });
  },
);

export default updateAvatarController;
