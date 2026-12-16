import { Request, Response } from "express";
import { catchError } from "../../../utils/catch-error";
import sendVerificationEmailService from "./service";

const sendVerificationEmailController = catchError(
  async (req: Request, res: Response) => {
    const result = await sendVerificationEmailService(+req.user.id);

    return res.status(200).json({
      status: "success",
      message: result.message,
    });
  },
);

export default sendVerificationEmailController;
