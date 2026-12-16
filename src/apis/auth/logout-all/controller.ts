import { Request, Response } from "express";
import { clearRefreshCookieOptions } from "../../../options/cookie-options";
import { catchError } from "../../../utils/catch-error";
import logoutAllService from "./service";

const logoutAllController = catchError(async (req: Request, res: Response) => {
  await logoutAllService(+req.user.id);

  res.clearCookie("refreshToken", clearRefreshCookieOptions);

  return res.status(200).json({
    status: "success",
    message: "Logged out from all devices successfully.",
  });
});

export default logoutAllController;
