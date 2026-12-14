import { catchError } from "../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../utils/pagination";
import { Request, Response } from "express";
import feedService from "./service";

const feedController = catchError(async (req: Request, res: Response) => {
  const userId = req.user.id;

  const pagination = parseCursorPaginationQuery(req.query);
  if (!pagination.ok) {
    return res.status(400).json({
      success: false,
      message: pagination.message,
    });
  }
  const { limit, cursor } = pagination;

  const posts = await feedService(userId, limit, cursor);

  const nextCursor = posts.length > 0 ? posts[posts.length - 1].id : null;

  return res.status(200).json({
    status: "success",
    results: posts.length,
    data: {
      posts,
      nextCursor,
    },
  });
});

export default feedController;
