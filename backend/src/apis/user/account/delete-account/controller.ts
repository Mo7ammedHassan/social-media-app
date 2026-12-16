import { Request, Response } from "express";
import { clearRefreshCookieOptions } from "../../../../options/cookie-options";
import { catchError } from "../../../../utils/catch-error";
import deleteAccountService from "./service";

const deleteAccountController = catchError(
  async (req: Request<{}, {}, { password: string }>, res: Response) => {
    await deleteAccountService(+req.user.id, req.body.password);

    res.clearCookie("refreshToken", clearRefreshCookieOptions);

    return res.status(200).json({
      success: true,
      message: "Account deleted successfully.",
    });
  },
);

export default deleteAccountController;
