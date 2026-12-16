import { Request, Response } from "express";
import { NotificationSettingsUpdateDTO } from "../../../../Repositories/notification-settings.repository";
import { catchError } from "../../../../utils/catch-error";
import updateNotificationSettingsService from "./service";

const updateNotificationSettingsController = catchError(
  async (
    req: Request<{}, {}, NotificationSettingsUpdateDTO>,
    res: Response,
  ) => {
    const settings = await updateNotificationSettingsService(
      +req.user.id,
      req.body,
    );

    return res.status(200).json({
      success: true,
      message: "Notification settings updated successfully",
      data: { settings },
    });
  },
);

export default updateNotificationSettingsController;
