import { Request, Response } from "express";
import AppError from "../../../utils/app-error";
import { catchError } from "../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../utils/pagination";
import searchUsersService from "./service";

const searchUsersController = catchError(
  async (req: Request, res: Response) => {
    const query =
      typeof req.query.q === "string" ? req.query.q.trim() : "";

    if (!query || query.length > 100) {
      throw new AppError(
        "Search query 'q' is required and must not exceed 100 characters",
        400,
      );
    }

    const parsedPagination = parseCursorPaginationQuery(
      req.query as Record<string, unknown>,
    );
    if (!parsedPagination.ok) {
      throw new AppError(parsedPagination.message, 400);
    }

    const result = await searchUsersService({
      currentUserId: +req.user.id,
      query,
      limit: parsedPagination.limit,
      cursor: parsedPagination.cursor,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  },
);

export default searchUsersController;
