import { Router } from "express";
import { authenticate } from "../../middlewares/authentication";
import listNotificationsController from "./list-notifications/controller";
import streamNotificationsController from "./stream/controller";
import markAllNotificationsReadController from "./mark-all-read/controller";
import markNotificationReadController from "./mark-read/controller";
import deleteNotificationController from "./delete-notification/controller";

const notificationsRouter = Router();

notificationsRouter.use(authenticate);

// List & Real-time Stream (static routes before /:notificationId)
notificationsRouter.get("/", listNotificationsController);
notificationsRouter.get("/stream", streamNotificationsController);
notificationsRouter.patch("/read-all", markAllNotificationsReadController);

// Single Notification Actions
notificationsRouter.patch("/:notificationId/read", markNotificationReadController);
notificationsRouter.delete("/:notificationId", deleteNotificationController);

export default notificationsRouter;
