import { catchError } from "../../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../../utils/pagination";
import { Request, Response } from "express";
import listPostsService from "./service";
import postStatus from "../../../../enums/post-status";

const allowedStatuses = new Set<string>(Object.values(postStatus));

const listPostsController = catchError(async (req: Request, res: Response) => {
  const groupId = Number(req.params.groupId);
  const userId = Number(req.user.id);
  const rawStatus = req.query.status;

  if (!Number.isInteger(groupId) || groupId <= 0) {
    return res.status(400).json({
      success: false,
      message: "A valid group ID is required",
    });
  }

  let status: postStatus | undefined;
  if (rawStatus !== undefined) {
    if (typeof rawStatus !== "string" || !allowedStatuses.has(rawStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post status",
      });
    }
    status = rawStatus as postStatus;
  }

  const pagination = parseCursorPaginationQuery(req.query);
  if (!pagination.ok) {
    return res.status(400).json({
      success: false,
      message: pagination.message,
    });
  }
  const { limit, cursor } = pagination;

  const posts = await listPostsService(groupId, userId, status, limit, cursor);
  const nextCursor = posts.length > 0 ? posts[posts.length - 1].id : null;

  return res.status(200).json({
    success: true,
    data: posts,
    nextCursor,
  });
});

export default listPostsController;
