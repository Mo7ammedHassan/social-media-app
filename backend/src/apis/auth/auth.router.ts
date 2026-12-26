import express from "express";
import { authenticate } from "../../middlewares/authentication";
import { authRateLimiter } from "../../middlewares/rate-limit";
import validate from "../../middlewares/validate-body.middleware";
import changePasswordController from "./change-password/controller";
import { changePasswordSchema } from "./change-password/validation";
import forgotPasswordController from "./forgot-password/controller";
import { forgotPasswordSchema } from "./forgot-password/validation";
import loginController from "./login/controller";
import { loginSchema } from "./login/validation";
import logoutAllController from "./logout-all/controller";
import logout from "./logout/controller";
import getMeController from "./me/controller";
import refreshTokenController from "./refresh-token/controller";
import registerController from "./register/controller";
import { registerSchema } from "./register/validation";
import resetPasswordController from "./reset-password/controller";
import { resetPasswordSchema } from "./reset-password/validation";
import sendVerificationEmailController from "./send-verification-email/controller";
import verifyEmailController from "./verify-email/controller";
import { verifyEmailSchema } from "./verify-email/validation";

const authRouter = express.Router();

// --- Public Auth Routes ---
authRouter.post(
  "/register",
  authRateLimiter,
  validate(registerSchema),
  registerController,
);
authRouter.post(
  "/login",
  authRateLimiter,
  validate(loginSchema),
  loginController,
);
authRouter.post("/logout", logout);
authRouter.post("/refresh-token", refreshTokenController);
authRouter.post(
  "/forgot-password",
  authRateLimiter,
  validate(forgotPasswordSchema),
  forgotPasswordController,
);
authRouter.post(
  "/reset-password",
  authRateLimiter,
  validate(resetPasswordSchema),
  resetPasswordController,
);

// --- Authenticated Account Routes ---
authRouter.get("/me", authenticate, getMeController);
authRouter.post("/logout-all", authenticate, logoutAllController);
authRouter.post(
  "/send-verification-email",
  authRateLimiter,
  authenticate,
  sendVerificationEmailController,
);
authRouter.post(
  "/verify-email",
  authRateLimiter,
  authenticate,
  validate(verifyEmailSchema),
  verifyEmailController,
);
authRouter.patch(
  "/change-password",
  authenticate,
  validate(changePasswordSchema),
  changePasswordController,
);

export default authRouter;
