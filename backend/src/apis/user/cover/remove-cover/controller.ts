import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import removeCoverService from "./service";

const removeCoverController = catchError(
  async (req: Request, res: Response) => {
    const result = await removeCoverService(+req.user.id);

    return res.status(200).json({
      success: true,
      message: result.removed
        ? "Cover removed successfully"
        : "No cover to remove",
      data: result,
    });
  },
);

export default removeCoverController;
