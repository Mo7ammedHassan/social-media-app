import { Request, Response } from "express";
import AppError from "../../../../utils/app-error";
import { catchError } from "../../../../utils/catch-error";
import removeMemberService from "./service";

const removeMemberController = catchError(
  async (req: Request, res: Response) => {
    const groupId = Number(req.params.groupId);
    const targetUserId = Number(req.params.targetUserId);

    if (
      !Number.isInteger(groupId) ||
      groupId <= 0 ||
      !Number.isInteger(targetUserId) ||
      targetUserId <= 0
    ) {
      throw new AppError("Valid group ID and target user ID are required", 400);
    }

    await removeMemberService(groupId, +req.user.id, targetUserId);

    return res.status(200).json({
      success: true,
      message: "Member removed from group successfully",
    });
  },
);

export default removeMemberController;
