import { Request, Response } from "express";
import { catchError } from "../../../utils/catch-error";
import markAllNotificationsReadService from "./service";

const markAllNotificationsReadController = catchError(
  async (req: Request, res: Response) => {
    const data = await markAllNotificationsReadService(req.user.id);

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      data,
    });
  },
);

export default markAllNotificationsReadController;
