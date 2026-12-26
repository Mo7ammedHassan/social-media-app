import type { OpenAPIV3 } from "openapi-types";

export const authPaths: OpenAPIV3.PathsObject = {
  "/auth/register": {
    post: {
      tags: ["Auth"],
      operationId: "registerUser",
      summary: "Register a new user account",
      description:
        "Public endpoint. Validates `registerSchema` (`name`, lowercased `email`, strong `password`, `confirmPassword`, and `dateOfBirth` or `dbo` alias in `YYYY-MM-DD` with valid calendar date and age `>= 10`). Creates `User` (`role: \"user\"`), `Profile` (with default bio `\"Hello, I'm new to Facebook\"`), and `LoginSession` (SHA-256 hashed refresh token), emits non-blocking `ACCOUNT_WELCOME` notification, and sets the `refreshToken` HttpOnly cookie.",
      security: [],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/RegisterRequest" },
            example: {
              name: "John Doe",
              email: "john.doe@example.com",
              password: "StrongPass1!",
              confirmPassword: "StrongPass1!",
              dateOfBirth: "2000-05-15",
            },
          },
        },
      },
      responses: {
        "201": {
          description: "User registered successfully; returns access JWT and sets `refreshToken` cookie.",
          headers: {
            "Set-Cookie": {
              description: "HttpOnly `refreshToken` cookie (`SameSite=Strict`, `maxAge=15d` default).",
              schema: { type: "string", example: "refreshToken=<jwt>; Path=/; HttpOnly; SameSite=Strict" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthTokenResponse" },
              example: {
                status: "success",
                token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                data: {
                  user: {
                    id: 7,
                    name: "John Doe",
                    email: "john.doe@example.com",
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Validation error, missing fields, password mismatch, underage (< 10), or email already exists (including soft-deleted users).",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              examples: {
                userExists: {
                  summary: "Duplicate email",
                  value: { status: "fail", message: "User already exists" },
                },
                validation: {
                  summary: "Zod validation error",
                  value: { status: "fail", message: "Passwords do not match" },
                },
              },
            },
          },
        },
      },
    },
  },

  "/auth/login": {
    post: {
      tags: ["Auth"],
      operationId: "loginUser",
      summary: "Authenticate with email and password",
      description:
        "Public endpoint. Validates `loginSchema`, rejects missing or soft-deleted users (`deletedAt !== null`) with `400`, verifies `bcrypt` password before checking `isBlocked` (`403`) to avoid status enumeration, creates a `LoginSession` (SHA-256 hashed refresh token), emits `NEW_LOGIN` notification, sets `refreshToken` HttpOnly cookie, and returns HTTP `201`.",
      security: [],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/LoginRequest" },
            example: {
              email: "john.doe@example.com",
              password: "StrongPass1!",
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Login successful; returns access JWT and sets `refreshToken` cookie.",
          headers: {
            "Set-Cookie": {
              description: "HttpOnly `refreshToken` cookie.",
              schema: { type: "string", example: "refreshToken=<jwt>; Path=/; HttpOnly; SameSite=Strict" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthTokenResponse" },
              example: {
                status: "success",
                token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                data: {
                  user: {
                    id: 7,
                    name: "John Doe",
                    email: "john.doe@example.com",
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Validation error, user not found (or soft-deleted), or invalid password.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              examples: {
                userNotFound: {
                  summary: "Unknown or soft-deleted user",
                  value: { status: "fail", message: "User not found" },
                },
                invalidPassword: {
                  summary: "Wrong password",
                  value: { status: "fail", message: "Invalid password" },
                },
              },
            },
          },
        },
        "403": {
          description: "Account is blocked (`isBlocked === true`) after password match.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Your account has been blocked. Please contact support.",
              },
            },
          },
        },
      },
    },
  },

  "/auth/logout": {
    post: {
      tags: ["Auth"],
      operationId: "logoutUser",
      summary: "Log out current session",
      description:
        "Public idempotent endpoint. Reads the optional `refreshToken` cookie, revokes the matching active `LoginSession` if present, clears the `refreshToken` cookie, and returns a raw JSON string `\"Logout successfully\"`.",
      security: [],
      responses: {
        "200": {
          description: "Logged out and `refreshToken` cookie cleared.",
          headers: {
            "Set-Cookie": {
              description: "Clears `refreshToken` cookie.",
              schema: { type: "string" },
            },
          },
          content: {
            "application/json": {
              schema: {
                type: "string",
                enum: ["Logout successfully"],
                example: "Logout successfully",
              },
            },
          },
        },
      },
    },
  },

  "/auth/refresh-token": {
    post: {
      tags: ["Auth"],
      operationId: "refreshAccessToken",
      summary: "Rotate refresh token and issue a new access token",
      description:
        "Cookie-authenticated endpoint (`refreshToken` HttpOnly cookie). Verifies the refresh JWT (`JWT_REFRESH_SECRET_KEY`), checks the SHA-256 hashed `LoginSession`, detects reuse of revoked tokens or concurrent rotation races (revoking all active user sessions), checks `deletedAt`/`isBlocked`, atomically rotates the session, and sets a new `refreshToken` cookie. Clears the cookie on any `401` or `403` error.",
      security: [{ RefreshTokenCookie: [] }],
      responses: {
        "200": {
          description: "Session rotated; returns new access JWT and sets new `refreshToken` cookie.",
          headers: {
            "Set-Cookie": {
              description: "Rotated HttpOnly `refreshToken` cookie.",
              schema: { type: "string" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RefreshTokenResponse" },
              example: {
                status: "success",
                token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
              },
            },
          },
        },
        "401": {
          description: "Missing, invalid, expired, or reused refresh token, or deleted user (cookie cleared).",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              examples: {
                missing: {
                  summary: "Missing cookie",
                  value: { status: "fail", message: "Refresh token is required" },
                },
                reuseDetected: {
                  summary: "Revoked token reuse detected",
                  value: {
                    status: "fail",
                    message: "Refresh token reuse detected. Please log in again.",
                  },
                },
                expired: {
                  summary: "Expired session",
                  value: {
                    status: "fail",
                    message: "Refresh token expired. Please log in again.",
                  },
                },
              },
            },
          },
        },
        "403": {
          description: "User account is blocked (all active sessions revoked and cookie cleared).",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Your account has been blocked. Please contact support.",
              },
            },
          },
        },
      },
    },
  },

  "/auth/forgot-password": {
    post: {
      tags: ["Auth"],
      operationId: "forgotPassword",
      summary: "Request a password reset OTP",
      description:
        "Public endpoint. Validates `forgotPasswordSchema`. To prevent account enumeration, always returns `200` with the same generic message even if the email does not exist, is soft-deleted, or is blocked. For active non-blocked accounts, generates a 6-digit CSPRNG OTP (15-minute TTL, SHA-256 hashed), sends it via email, and emits `PASSWORD_RESET_REQUESTED`.",
      security: [],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ForgotPasswordRequest" },
            example: { email: "john.doe@example.com" },
          },
        },
      },
      responses: {
        "200": {
          description: "Generic confirmation response.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthMessageResponse" },
              example: {
                status: "success",
                message: "If an account with that email exists, a password reset code has been sent.",
              },
            },
          },
        },
        "400": {
          description: "Invalid email format.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "email not valid" },
            },
          },
        },
      },
    },
  },

  "/auth/reset-password": {
    post: {
      tags: ["Auth"],
      operationId: "resetPassword",
      summary: "Reset password using a 6-digit OTP",
      description:
        "Public endpoint. Validates `resetPasswordSchema` (`email`, 6-digit `code`, strong `newPassword`, `confirmNewPassword`). Atomically consumes the OTP, hashes and updates `User.password`, revokes all active `LoginSession` rows, clears `refreshToken` cookie, and emits `PASSWORD_CHANGED`.",
      security: [],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ResetPasswordRequest" },
            example: {
              email: "john.doe@example.com",
              code: "482910",
              newPassword: "NewStrongPass2@",
              confirmNewPassword: "NewStrongPass2@",
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Password reset and all active sessions revoked.",
          headers: {
            "Set-Cookie": {
              description: "Clears `refreshToken` cookie.",
              schema: { type: "string" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthMessageResponse" },
              example: {
                status: "success",
                message: "Password has been reset successfully. Please log in again.",
              },
            },
          },
        },
        "400": {
          description: "Validation error or invalid/expired OTP (also returned for unknown/deleted emails).",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Invalid or expired verification code",
              },
            },
          },
        },
        "403": {
          description: "Account is blocked.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Your account has been blocked. Please contact support.",
              },
            },
          },
        },
      },
    },
  },

  "/auth/me": {
    get: {
      tags: ["Auth"],
      operationId: "getAuthenticatedUser",
      summary: "Get the currently authenticated user's account summary",
      description:
        "Requires `BearerAuth`. Returns `UserRepository.findAccountSummaryById` (excludes `password`, `isBlocked`, `deletedAt`, `imageId`, and `profile`).",
      responses: {
        "200": {
          description: "Authenticated user account summary.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthMeResponse" },
              example: {
                status: "success",
                data: {
                  user: {
                    id: 7,
                    publicId: "9f8e7d6c5b4a32109f8e7d6c5b4a3210",
                    username: "john-doe-9f8e7d6c5b4a3210",
                    name: "John Doe",
                    email: "john.doe@example.com",
                    role: "user",
                    isEmailVerified: true,
                    createdAt: "2026-12-01T10:00:00.000Z",
                    updatedAt: "2026-12-10T12:00:00.000Z",
                    image: { filePath: "uploads/avatar-1760000000000.jpg" },
                  },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "User not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "User not found" },
            },
          },
        },
      },
    },
  },

  "/auth/logout-all": {
    post: {
      tags: ["Auth"],
      operationId: "logoutAllDevices",
      summary: "Revoke all active sessions for the current user",
      description:
        "Requires `BearerAuth`. Revokes all active `LoginSession` rows (`revokedAt = now`) for the caller and clears the `refreshToken` cookie. Existing short-lived access JWTs remain valid until their natural expiration.",
      responses: {
        "200": {
          description: "All refresh sessions revoked and cookie cleared.",
          headers: {
            "Set-Cookie": {
              description: "Clears `refreshToken` cookie.",
              schema: { type: "string" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthMessageResponse" },
              example: {
                status: "success",
                message: "Logged out from all devices successfully.",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/auth/send-verification-email": {
    post: {
      tags: ["Auth"],
      operationId: "sendVerificationEmail",
      summary: "Send a 6-digit email verification OTP",
      description:
        "Requires `BearerAuth`. Generates a 6-digit CSPRNG OTP (`emailVerification`, 15-minute TTL, SHA-256 hashed), replaces prior verification codes for the user, and sends it to the user's email.",
      responses: {
        "200": {
          description: "Verification code sent.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthMessageResponse" },
              example: {
                status: "success",
                message: "Verification code sent to your email.",
              },
            },
          },
        },
        "400": {
          description: "Email is already verified.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Email is already verified" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "User not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "User not found" },
            },
          },
        },
      },
    },
  },

  "/auth/verify-email": {
    post: {
      tags: ["Auth"],
      operationId: "verifyEmail",
      summary: "Verify email address using a 6-digit OTP",
      description:
        "Requires `BearerAuth`. Validates `verifyEmailSchema` (`code`), atomically consumes the `emailVerification` OTP, and sets `User.isEmailVerified = true`.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/VerifyEmailRequest" },
            example: { code: "193847" },
          },
        },
      },
      responses: {
        "200": {
          description: "Email verified successfully.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthMessageResponse" },
              example: {
                status: "success",
                message: "Email verified successfully.",
              },
            },
          },
        },
        "400": {
          description: "Validation error, email already verified, or invalid/expired verification code.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              examples: {
                alreadyVerified: {
                  summary: "Already verified",
                  value: { status: "fail", message: "Email is already verified" },
                },
                invalidCode: {
                  summary: "Invalid or expired OTP",
                  value: { status: "fail", message: "Invalid or expired verification code" },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "User not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "User not found" },
            },
          },
        },
      },
    },
  },

  "/auth/change-password": {
    patch: {
      tags: ["Auth"],
      operationId: "changePassword",
      summary: "Change password for the authenticated user",
      description:
        "Requires `BearerAuth`. Validates `changePasswordSchema` (strong `newPassword` differing from `currentPassword`, matching `confirmNewPassword`), verifies `currentPassword`, atomically updates `User.password` and revokes all active `LoginSession` rows, clears `refreshToken` cookie, and emits `PASSWORD_CHANGED`.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ChangePasswordRequest" },
            example: {
              currentPassword: "StrongPass1!",
              newPassword: "NewStrongPass2@",
              confirmNewPassword: "NewStrongPass2@",
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Password changed and all sessions revoked.",
          headers: {
            "Set-Cookie": {
              description: "Clears `refreshToken` cookie.",
              schema: { type: "string" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AuthMessageResponse" },
              example: {
                status: "success",
                message: "Password changed successfully. Please log in again.",
              },
            },
          },
        },
        "400": {
          description: "Validation error or incorrect current password.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Current password is incorrect" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "User not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "User not found" },
            },
          },
        },
      },
    },
  },
};
