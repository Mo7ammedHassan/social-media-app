import { Request, Response } from "express";
import AppError from "../../../../utils/app-error";
import { catchError } from "../../../../utils/catch-error";
import updateCoverService from "./service";

const updateCoverController = catchError(
  async (req: Request, res: Response) => {
    if (!req.file) {
      throw new AppError("Cover image is required", 400);
    }

    const image = await updateCoverService({
      userId: +req.user.id,
      file: req.file,
    });

    return res.status(200).json({
      success: true,
      message: "Cover updated successfully",
      data: { image },
    });
  },
);

export default updateCoverController;
