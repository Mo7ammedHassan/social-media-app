import { Request, Response } from "express";
import { clearRefreshCookieOptions } from "../../../options/cookie-options";
import { catchError } from "../../../utils/catch-error";
import resetPasswordService from "./service";

interface ResetPasswordBody {
  email: string;
  code: string;
  newPassword: string;
  confirmNewPassword: string;
}

const resetPasswordController = catchError(
  async (req: Request<{}, {}, ResetPasswordBody>, res: Response) => {
    const { email, code, newPassword } = req.body;
    const result = await resetPasswordService({ email, code, newPassword });

    res.clearCookie("refreshToken", clearRefreshCookieOptions);

    return res.status(200).json({
      status: "success",
      message: result.message,
    });
  },
);

export default resetPasswordController;
