import { Request, Response } from "express";
import { catchError } from "../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../utils/pagination";
import listNotificationsService from "./service";

const listNotificationsController = catchError(
  async (req: Request, res: Response) => {
    let isRead: boolean | undefined;
    if (req.query.isRead !== undefined) {
      const rawIsRead = req.query.isRead;
      if (typeof rawIsRead !== "string") {
        return res.status(400).json({
          success: false,
          message: "isRead must be a boolean",
        });
      }
      const normalized = rawIsRead.trim().toLowerCase();
      if (normalized === "true") {
        isRead = true;
      } else if (normalized === "false") {
        isRead = false;
      } else if (normalized !== "") {
        return res.status(400).json({
          success: false,
          message: "isRead must be true or false",
        });
      }
    }

    const pagination = parseCursorPaginationQuery(req.query);
    if (!pagination.ok) {
      return res.status(400).json({
        success: false,
        message: pagination.message,
      });
    }
    const { limit, cursor } = pagination;

    const { notifications, unreadCount, nextCursor, hasMore } =
      await listNotificationsService({
        currentUserId: req.user.id,
        isRead,
        limit,
        cursor,
      });

    return res.status(200).json({
      success: true,
      results: notifications.length,
      data: {
        notifications,
        unreadCount,
        nextCursor,
        hasMore,
      },
    });
  },
);

export default listNotificationsController;
