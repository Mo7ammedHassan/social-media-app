import { Request, Response } from "express";
import { catchError } from "../../../utils/catch-error";
import verifyEmailService from "./service";

const verifyEmailController = catchError(
  async (req: Request<{}, {}, { code: string }>, res: Response) => {
    const result = await verifyEmailService(+req.user.id, req.body.code);

    return res.status(200).json({
      status: "success",
      message: result.message,
    });
  },
);

export default verifyEmailController;
