import { Request, Response } from "express";
import { catchError } from "../../../utils/catch-error";
import markNotificationReadService from "./service";

const markNotificationReadController = catchError(
  async (req: Request, res: Response) => {
    const notificationId = Number(req.params.notificationId);
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid notification ID is required",
      });
    }

    const notification = await markNotificationReadService({
      currentUserId: req.user.id,
      notificationId,
    });

    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: notification,
    });
  },
);

export default markNotificationReadController;
