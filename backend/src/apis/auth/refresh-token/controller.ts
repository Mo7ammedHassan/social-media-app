import { Request, Response } from "express";
import cookieOptions, {
  clearRefreshCookieOptions,
} from "../../../options/cookie-options";
import AppError from "../../../utils/app-error";
import { catchError } from "../../../utils/catch-error";
import refreshTokenService from "./service";

const refreshTokenController = catchError(
  async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.refreshToken;

    try {
      const result = await refreshTokenService(refreshToken);

      res.cookie("refreshToken", result.refreshToken, cookieOptions);

      return res.status(200).json({
        status: "success",
        token: result.token,
      });
    } catch (err) {
      if (
        err instanceof AppError &&
        (err.statusCode === 401 || err.statusCode === 403)
      ) {
        res.clearCookie("refreshToken", clearRefreshCookieOptions);
      }
      throw err;
    }
  },
);

export default refreshTokenController;
