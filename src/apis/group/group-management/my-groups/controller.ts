import { Request, Response } from "express";
import AppError from "../../../../utils/app-error";
import { catchError } from "../../../../utils/catch-error";
import { parseCursorPaginationQuery } from "../../../../utils/pagination";
import myGroupsService from "./service";

const myGroupsController = catchError(async (req: Request, res: Response) => {
  const parsed = parseCursorPaginationQuery(
    req.query as Record<string, unknown>,
  );
  if (!parsed.ok) {
    throw new AppError(parsed.message, 400);
  }

  const result = await myGroupsService(
    +req.user.id,
    parsed.limit,
    parsed.cursor,
  );

  return res.status(200).json({
    success: true,
    data: result,
  });
});

export default myGroupsController;
