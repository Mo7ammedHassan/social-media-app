import { Request, Response } from "express";
import { catchError } from "../../../utils/catch-error";
import getMeService from "./service";

const getMeController = catchError(async (req: Request, res: Response) => {
  const user = await getMeService(+req.user.id);

  return res.status(200).json({
    status: "success",
    data: { user },
  });
});

export default getMeController;
