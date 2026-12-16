import { Router } from "express";
import { authenticate } from "../../middlewares/authentication";
import validate from "../../middlewares/validate-body.middleware";
import deleteNotificationController from "./delete-notification/controller";
import listNotificationsController from "./list-notifications/controller";
import markAllNotificationsReadController from "./mark-all-read/controller";
import markNotificationReadController from "./mark-read/controller";
import getNotificationSettingsController from "./settings/get-settings/controller";
import resetNotificationSettingsController from "./settings/reset-settings/controller";
import updateNotificationSettingsController from "./settings/update-settings/controller";
import { updateNotificationSettingsSchema } from "./settings/update-settings/validation";
import streamNotificationsController from "./stream/controller";

const notificationsRouter = Router();

notificationsRouter.use(authenticate);

// List & Real-time Stream (static routes before /:notificationId)
notificationsRouter.get("/", listNotificationsController);
notificationsRouter.get("/stream", streamNotificationsController);
notificationsRouter.patch("/read-all", markAllNotificationsReadController);

// Notification Settings (static routes before /:notificationId)
notificationsRouter.get("/settings", getNotificationSettingsController);
notificationsRouter.patch(
  "/settings",
  validate(updateNotificationSettingsSchema),
  updateNotificationSettingsController,
);
notificationsRouter.post("/settings/reset", resetNotificationSettingsController);

// Single Notification Actions
notificationsRouter.patch("/:notificationId/read", markNotificationReadController);
notificationsRouter.delete("/:notificationId", deleteNotificationController);

export default notificationsRouter;
