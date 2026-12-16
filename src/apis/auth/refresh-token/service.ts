import jwt from "jsonwebtoken";
import environment from "../../../config/environment";
import LoginSessionRepository from "../../../Repositories/login-session.repository";
import UserRepository from "../../../Repositories/user.repository";
import AppError from "../../../utils/app-error";
import createAuthTokens from "../../../utils/auth-tokens";
import hashRefreshToken from "../../../utils/hash-refresh-token";

const loginSessionRepo = new LoginSessionRepository();
const userRepo = new UserRepository();

interface RefreshJwtPayload {
  id: number;
}

const refreshTokenService = async (refreshToken?: string) => {
  if (!refreshToken) {
    throw new AppError("Refresh token is required", 401);
  }

  let decoded: RefreshJwtPayload;
  try {
    decoded = jwt.verify(
      refreshToken,
      environment.JWT_REFRESH_SECRET_KEY,
    ) as RefreshJwtPayload;
  } catch (err) {
    if (
      err instanceof jwt.TokenExpiredError ||
      err instanceof jwt.JsonWebTokenError
    ) {
      throw new AppError("Invalid or expired refresh token", 401);
    }
    throw err;
  }

  const hashedToken = hashRefreshToken(refreshToken);
  const session = await loginSessionRepo.findByRefreshToken(hashedToken);

  if (!session || session.userId !== Number(decoded.id)) {
    throw new AppError("Invalid refresh token", 401);
  }

  if (session.revokedAt) {
    await loginSessionRepo.revokeAllUserSessions(session.userId);
    throw new AppError(
      "Refresh token reuse detected. Please log in again.",
      401,
    );
  }

  if (session.expireAt <= new Date()) {
    await loginSessionRepo.revokeSession(session.id);
    throw new AppError("Refresh token expired. Please log in again.", 401);
  }

  const user = await userRepo.findById(session.userId);
  if (!user || user.deletedAt) {
    await loginSessionRepo.revokeAllUserSessions(session.userId);
    throw new AppError(
      "The user belonging to this token no longer exists.",
      401,
    );
  }

  if (user.isBlocked) {
    await loginSessionRepo.revokeAllUserSessions(session.userId);
    throw new AppError(
      "Your account has been blocked. Please contact support.",
      403,
    );
  }

  const {
    token,
    refreshToken: newRefreshToken,
    expireAt,
  } = await createAuthTokens(user.id);
  const newHashedRefreshToken = hashRefreshToken(newRefreshToken);

  const rotationResult = await loginSessionRepo.rotateSession({
    oldSessionId: session.id,
    userId: user.id,
    newHashedRefreshToken,
    expireAt,
  });

  if (!rotationResult.rotated) {
    throw new AppError(
      "Refresh token reuse detected. Please log in again.",
      401,
    );
  }

  return { token, refreshToken: newRefreshToken, expireAt };
};

export default refreshTokenService;
