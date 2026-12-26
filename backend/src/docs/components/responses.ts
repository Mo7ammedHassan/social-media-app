import type { OpenAPIV3 } from "openapi-types";

export const responses: Record<string, OpenAPIV3.ResponseObject> = {
  BadRequestError: {
    description:
      "Bad Request — validation failed, invalid identifier, or invalid state transition. May use `AppError` shape (`{ status: \"fail\", message }`) or controller inline shape (`{ success: false, message }`).",
    content: {
      "application/json": {
        schema: {
          $ref: "#/components/schemas/BadRequestErrorBody",
        },
        examples: {
          appError: {
            summary: "AppError / Zod validation error",
            value: {
              status: "fail",
              message: "Invalid input data",
            },
          },
          inlineControllerError: {
            summary: "Inline controller validation error",
            value: {
              success: false,
              message: "A valid post ID is required",
            },
          },
        },
      },
    },
  },
  UnauthorizedError: {
    description:
      "Unauthorized — missing, expired, or invalid JWT access token, or user no longer exists / soft-deleted (`authenticate` middleware).",
    content: {
      "application/json": {
        schema: {
          $ref: "#/components/schemas/AppErrorResponse",
        },
        examples: {
          missingToken: {
            summary: "Missing Bearer token",
            value: {
              status: "fail",
              message: "You are not logged in. Please log in to get access",
            },
          },
          expiredToken: {
            summary: "Expired JWT",
            value: {
              status: "fail",
              message: "Token expired. Please log in again.",
            },
          },
          invalidToken: {
            summary: "Invalid JWT",
            value: {
              status: "fail",
              message: "Invalid token. Please log in again.",
            },
          },
          userDeleted: {
            summary: "Deleted or missing user",
            value: {
              status: "fail",
              message: "The user belonging to this token no longer exists.",
            },
          },
        },
      },
    },
  },
  ForbiddenError: {
    description:
      "Forbidden — authenticated user is blocked (`isBlocked: true`) or lacks permission/visibility for the target resource.",
    content: {
      "application/json": {
        schema: {
          $ref: "#/components/schemas/AppErrorResponse",
        },
        examples: {
          blockedAccount: {
            summary: "Blocked user account",
            value: {
              status: "fail",
              message: "Your account has been blocked. Please contact support.",
            },
          },
          insufficientPermission: {
            summary: "Authorization failure",
            value: {
              status: "fail",
              message: "You do not have permission to perform this action",
            },
          },
        },
      },
    },
  },
  NotFoundError: {
    description: "Not Found — target resource does not exist or has been soft-deleted.",
    content: {
      "application/json": {
        schema: {
          $ref: "#/components/schemas/AppErrorResponse",
        },
        example: {
          status: "fail",
          message: "Resource not found",
        },
      },
    },
  },
  ConflictError: {
    description: "Conflict — resource state or concurrency conflict.",
    content: {
      "application/json": {
        schema: {
          $ref: "#/components/schemas/AppErrorResponse",
        },
        example: {
          status: "fail",
          message: "Concurrent update conflict, please retry",
        },
      },
    },
  },
  InternalServerError: {
    description: "Internal Server Error — unexpected server or database error.",
    content: {
      "application/json": {
        schema: {
          $ref: "#/components/schemas/AppErrorResponse",
        },
        example: {
          status: "error",
          message: "Something went wrong on our side!",
        },
      },
    },
  },
};
