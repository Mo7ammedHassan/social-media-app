import { Request, RequestHandler, Response } from "express";
import logoutUser from "./service";
import { clearRefreshCookieOptions } from "../../../options/cookie-options";
import { catchError } from "../../../utils/catch-error";

const logout: RequestHandler<{}, string> = catchError(
  async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.refreshToken;

    await logoutUser(refreshToken);

    res.clearCookie("refreshToken", clearRefreshCookieOptions);

    res.status(200).json("Logout successfully");
  },
);

export default logout;
