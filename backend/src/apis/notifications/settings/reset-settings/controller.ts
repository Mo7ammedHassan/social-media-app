import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import resetNotificationSettingsService from "./service";

const resetNotificationSettingsController = catchError(
  async (req: Request, res: Response) => {
    const settings = await resetNotificationSettingsService(+req.user.id);

    return res.status(200).json({
      success: true,
      message: "Notification settings reset to defaults",
      data: { settings },
    });
  },
);

export default resetNotificationSettingsController;
