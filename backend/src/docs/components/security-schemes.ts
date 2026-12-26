import type { OpenAPIV3 } from "openapi-types";

export const securitySchemes: Record<string, OpenAPIV3.SecuritySchemeObject> = {
  BearerAuth: {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
    description:
      "JWT Access Token passed in the `Authorization: Bearer <accessToken>` header. Verified by `authenticate` (`src/middlewares/authentication.ts`) using `JWT_TOKEN_SECRET_KEY`. Rejects missing, expired, or invalid tokens and soft-deleted users (`deletedAt !== null`) with `401`, and blocked users (`isBlocked === true`) with `403`.",
  },
  RefreshTokenCookie: {
    type: "apiKey",
    in: "cookie",
    name: "refreshToken",
    description:
      "Refresh JWT stored in an `HttpOnly`, `SameSite=Strict` (`Secure` when `MODE_ENV=production`) cookie named `refreshToken`. Issued by `POST /auth/register` and `POST /auth/login`, rotated with reuse detection by `POST /auth/refresh-token`, and cleared by `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/reset-password`, `PATCH /auth/change-password`, and `DELETE /user/me`.",
  },
};
