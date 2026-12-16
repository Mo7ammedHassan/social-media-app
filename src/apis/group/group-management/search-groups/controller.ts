import { Request, Response } from "express";
import AppError from "../../../../utils/app-error";
import { catchError } from "../../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../../utils/pagination";
import searchGroupsService from "./service";

const searchGroupsController = catchError(
  async (req: Request, res: Response) => {
    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!query || query.length > 100) {
      throw new AppError(
        "Search query 'q' is required and must not exceed 100 characters",
        400,
      );
    }

    const parsed = parseCursorPaginationQuery(
      req.query as Record<string, unknown>,
    );
    if (!parsed.ok) {
      throw new AppError(parsed.message, 400);
    }

    const result = await searchGroupsService(
      +req.user.id,
      query,
      parsed.limit,
      parsed.cursor,
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  },
);

export default searchGroupsController;
