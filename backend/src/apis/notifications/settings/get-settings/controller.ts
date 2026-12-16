import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import getNotificationSettingsService from "./service";

const getNotificationSettingsController = catchError(
  async (req: Request, res: Response) => {
    const settings = await getNotificationSettingsService(+req.user.id);

    return res.status(200).json({
      success: true,
      data: { settings },
    });
  },
);

export default getNotificationSettingsController;
