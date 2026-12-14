import { Request, Response } from "express";
import { catchError } from "../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../utils/pagination";
import getUserTimelineService from "./service";

const getUserTimelineController = catchError(
  async (req: Request, res: Response) => {
    const currentUserId = req.user.id;
    const username =
      typeof req.params.username === "string" ? req.params.username.trim() : "";

    if (!username) {
      return res.status(400).json({
        success: false,
        message: "A valid username is required",
      });
    }

    const pagination = parseCursorPaginationQuery(req.query);
    if (!pagination.ok) {
      return res.status(400).json({
        success: false,
        message: pagination.message,
      });
    }
    const { limit, cursor } = pagination;

    const posts = await getUserTimelineService({
      currentUserId,
      username,
      limit,
      cursor,
    });

    const nextCursor = posts.length > 0 ? posts[posts.length - 1].id : null;

    return res.status(200).json({
      success: true,
      results: posts.length,
      data: {
        posts,
        nextCursor,
      },
    });
  },
);

export default getUserTimelineController;
