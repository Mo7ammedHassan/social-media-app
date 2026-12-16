import { Request, Response } from "express";
import { catchError } from "../../../utils/catch-error";
import forgotPasswordService from "./service";

const forgotPasswordController = catchError(
  async (req: Request<{}, {}, { email: string }>, res: Response) => {
    const result = await forgotPasswordService(req.body.email);

    return res.status(200).json({
      status: "success",
      message: result.message,
    });
  },
);

export default forgotPasswordController;
