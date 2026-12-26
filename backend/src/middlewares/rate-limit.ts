import { rateLimit } from "express-rate-limit";
import environment from "../config/environment";

const rateLimitMessage = {
  status: "fail",
  message: "Too many requests, please try again later.",
};

const sharedValidation =
  environment.ModeEnv !== "production" && environment.TRUST_PROXY === false
    ? { xForwardedForHeader: false }
    : undefined;

const shouldSkipGlobal = (req: { path: string }) => {
  if (!environment.RATE_LIMIT_ENABLED) return true;
  return (
    req.path.startsWith("/api-docs") ||
    req.path === "/notifications/stream"
  );
};

export const globalRateLimiter = rateLimit({
  windowMs: environment.RATE_LIMIT_WINDOW_MS,
  limit: environment.RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: rateLimitMessage,
  skip: shouldSkipGlobal,
  validate: sharedValidation,
});

export const authRateLimiter = rateLimit({
  windowMs: environment.RATE_LIMIT_WINDOW_MS,
  limit: environment.AUTH_RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: rateLimitMessage,
  skip: () => !environment.RATE_LIMIT_ENABLED,
  validate: sharedValidation,
});
