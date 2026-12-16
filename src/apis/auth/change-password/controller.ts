import { Request, Response } from "express";
import { clearRefreshCookieOptions } from "../../../options/cookie-options";
import { catchError } from "../../../utils/catch-error";
import changePasswordService from "./service";

interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

const changePasswordController = catchError(
  async (req: Request<{}, {}, ChangePasswordBody>, res: Response) => {
    const { currentPassword, newPassword } = req.body;
    const result = await changePasswordService(
      +req.user.id,
      currentPassword,
      newPassword,
    );

    res.clearCookie("refreshToken", clearRefreshCookieOptions);

    return res.status(200).json({
      status: "success",
      message: result.message,
    });
  },
);

export default changePasswordController;
