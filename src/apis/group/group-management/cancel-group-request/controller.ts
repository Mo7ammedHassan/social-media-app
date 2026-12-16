import { Request, Response } from "express";
import AppError from "../../../../utils/app-error";
import { catchError } from "../../../../utils/catch-error";
import cancelGroupRequestService from "./service";

const cancelGroupRequestController = catchError(
  async (req: Request, res: Response) => {
    const groupId = Number(req.params.groupId);
    if (!Number.isInteger(groupId) || groupId <= 0) {
      throw new AppError("A valid group ID is required", 400);
    }

    await cancelGroupRequestService(groupId, +req.user.id);

    return res.status(200).json({
      success: true,
      message: "Group join request cancelled",
    });
  },
);

export default cancelGroupRequestController;
