import { CookieOptions } from "express";
import environment from "../config/environment";

const refreshExpireInMs = Number(environment.JWT_REFRESH_TOKEN_EXPIRES_IN_MS);
const refreshMaxAgeMs =
  Number.isFinite(refreshExpireInMs) && refreshExpireInMs > 0
    ? refreshExpireInMs
    : 15 * 24 * 60 * 60 * 1000;

export const clearRefreshCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: environment.COOKIE_SAME_SITE,
  secure: environment.ModeEnv === "production" || environment.COOKIE_SAME_SITE === "none",
};

const cookieOptions: CookieOptions = {
  ...clearRefreshCookieOptions,
  maxAge: refreshMaxAgeMs,
};

export default cookieOptions;