import type { OpenAPIV3 } from "openapi-types";

export const userPaths: OpenAPIV3.PathsObject = {
  "/user/search": {
    get: {
      tags: ["Users & Accounts"],
      operationId: "searchUsers",
      summary: "Search active users by name, username, or exact email",
      description:
        "Requires `BearerAuth`. Case-insensitive substring search on `name` and `username`, plus exact lowercase match on `email` (email is never exposed in response). Excludes the caller, soft-deleted users (`deletedAt !== null`), and blocked users (`isBlocked === true`). Batches friendship statuses via `FriendRepository.getFriendshipStatusesForUsers`.",
      parameters: [
        { $ref: "#/components/parameters/SearchQueryParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated matching users ordered by `id desc`.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UserSearchResponse" },
              example: {
                success: true,
                data: {
                  users: [
                    {
                      id: 12,
                      publicId: "a1b2c3d4e5f60718293a4b5c6d7e8f90",
                      username: "jane-smith-a1b2c3d4",
                      name: "Jane Smith",
                      image: { filePath: "uploads/avatar-1760000000000.jpg" },
                      isPrivate: false,
                      friendshipStatus: "accepted",
                    },
                  ],
                  nextCursor: null,
                  hasMore: false,
                },
              },
            },
          },
        },
        "400": {
          description: "Missing/too-long `q`, invalid `limit`, or invalid `cursor`.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Search query 'q' is required and must not exceed 100 characters",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/user/me": {
    patch: {
      tags: ["Users & Accounts"],
      operationId: "updateMyAccount",
      summary: "Update the authenticated user's account name",
      description:
        "Requires `BearerAuth`. Validates `updateAccountSchema` (`name` trimmed, 1..100 chars) and updates `User.name` for `req.user.id`.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateAccountRequest" },
            example: { name: "Johnathan Doe" },
          },
        },
      },
      responses: {
        "200": {
          description: "Account updated successfully.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateAccountResponse" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "User not found or soft-deleted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "User not found" },
            },
          },
        },
      },
    },
    delete: {
      tags: ["Users & Accounts"],
      operationId: "deleteMyAccount",
      summary: "Soft-delete the authenticated user's account",
      description:
        "Requires `BearerAuth`. Validates `deleteAccountSchema` (`password`), verifies current password via `bcrypt.compare`, atomically sets `User.deletedAt`, revokes all active `LoginSession` rows, deletes all `VerificationCode` rows, and clears the `refreshToken` cookie.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/DeleteAccountRequest" },
            example: { password: "StrongPass1!" },
          },
        },
      },
      responses: {
        "200": {
          description: "Account soft-deleted and `refreshToken` cookie cleared.",
          headers: {
            "Set-Cookie": {
              description: "Clears `refreshToken` cookie.",
              schema: { type: "string" },
            },
          },
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "Account deleted successfully.",
              },
            },
          },
        },
        "400": {
          description: "Missing password or invalid password.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Invalid password" },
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

  "/user/profile/me": {
    get: {
      tags: ["Profiles & Media"],
      operationId: "getMyProfile",
      summary: "Get the authenticated user's profile",
      description:
        "Requires `BearerAuth`. Returns the caller's full `Profile` record including `cover` (`id`, `publicId`, `fileName`, `filePath`), or `data: null` if no profile exists.",
      responses: {
        "200": {
          description: "Caller's profile (or `null` if absent).",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    allOf: [{ $ref: "#/components/schemas/MyProfile" }],
                    nullable: true,
                  },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/user/profile/me/update-data": {
    patch: {
      tags: ["Profiles & Media"],
      operationId: "updateMyProfileData",
      summary: "Update the authenticated user's profile fields",
      description:
        "Requires `BearerAuth`. Validates flat `updateProfileSchema` (rejects empty `{}`). Nullable fields (`bio`, `gender`, `city`, `country`, `school`, `education`, `work`) can be cleared by passing `null`. `dateOfBirth` accepts `YYYY-MM-DD` or ISO strings and enforces age `>= 10`. Returns scalar `Profile` fields (without `cover`).",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateProfileRequest" },
            example: {
              bio: "Backend engineer working with TypeScript & PostgreSQL.",
              city: "Cairo",
              country: "Egypt",
              isPrivate: false,
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Profile updated successfully.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateProfileResponse" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Profile record not found (`P2025`).",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "No record found with the given identifier." },
            },
          },
        },
      },
    },
  },

  "/user/profile/me/avatar": {
    patch: {
      tags: ["Profiles & Media"],
      operationId: "updateMyAvatar",
      summary: "Upload or replace the authenticated user's avatar",
      description:
        "Requires `BearerAuth`. Accepts `multipart/form-data` with field `avatar` (JPEG, PNG, WEBP, or GIF; max 5MB). Atomically replaces `User.imageId`, removes the previous `Image` record and disk file, and cleans up the temp file on failure.",
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["avatar"],
              properties: {
                avatar: {
                  type: "string",
                  format: "binary",
                  description: "Image file (JPEG, PNG, WEBP, or GIF; max 5MB).",
                },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Avatar updated successfully.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ImageUploadResponse" },
              example: {
                success: true,
                message: "Avatar updated successfully",
                data: {
                  image: {
                    id: 10,
                    publicId: "a1b2c3d4e5f60718293a4b5c6d7e8f90",
                    fileName: "avatar.jpg",
                    filePath: "uploads/avatar-1760000000000.jpg",
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Missing file, unsupported MIME type, or file > 5MB.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Invalid image format. Allowed formats: JPEG, PNG, WEBP, GIF",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
    delete: {
      tags: ["Profiles & Media"],
      operationId: "removeMyAvatar",
      summary: "Remove the authenticated user's avatar",
      description:
        "Requires `BearerAuth`. Idempotent: clears `User.imageId`, deletes the `Image` record and disk file (`removed: true`), or returns `removed: false` if no avatar was set.",
      responses: {
        "200": {
          description: "Avatar removed or already absent.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/MediaRemoveResponse" },
              examples: {
                removed: {
                  summary: "Avatar removed",
                  value: {
                    success: true,
                    message: "Avatar removed successfully",
                    data: { removed: true },
                  },
                },
                none: {
                  summary: "No avatar set",
                  value: {
                    success: true,
                    message: "No avatar to remove",
                    data: { removed: false },
                  },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },

  "/user/profile/me/cover": {
    patch: {
      tags: ["Profiles & Media"],
      operationId: "updateMyCover",
      summary: "Upload or replace the authenticated user's profile cover",
      description:
        "Requires `BearerAuth`. Accepts `multipart/form-data` with field `cover` (JPEG, PNG, WEBP, or GIF; max 5MB). Atomically replaces `Profile.coverId`, deletes the previous `Image` record and disk file, and cleans up the temp file on failure.",
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["cover"],
              properties: {
                cover: {
                  type: "string",
                  format: "binary",
                  description: "Cover image file (JPEG, PNG, WEBP, or GIF; max 5MB).",
                },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Cover updated successfully.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ImageUploadResponse" },
              example: {
                success: true,
                message: "Cover updated successfully",
                data: {
                  image: {
                    id: 11,
                    publicId: "b2c3d4e5f60718293a4b5c6d7e8f9012",
                    fileName: "cover.png",
                    filePath: "uploads/cover-1760000000000.png",
                  },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
    delete: {
      tags: ["Profiles & Media"],
      operationId: "removeMyCover",
      summary: "Remove the authenticated user's profile cover",
      description:
        "Requires `BearerAuth`. Idempotent: clears `Profile.coverId`, deletes the `Image` record and disk file (`removed: true`), or returns `removed: false` if no cover was set.",
      responses: {
        "200": {
          description: "Cover removed or already absent.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/MediaRemoveResponse" },
              examples: {
                removed: {
                  summary: "Cover removed",
                  value: {
                    success: true,
                    message: "Cover removed successfully",
                    data: { removed: true },
                  },
                },
                none: {
                  summary: "No cover set",
                  value: {
                    success: true,
                    message: "No cover to remove",
                    data: { removed: false },
                  },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },

  "/user/profile/{username}": {
    get: {
      tags: ["Profiles & Media"],
      operationId: "getProfileByUsername",
      summary: "View a user's profile by username",
      description:
        "Requires `BearerAuth`. Rejects soft-deleted users (`404`). If `profile.isPrivate === true` and the caller is neither the owner nor an accepted friend, returns a redacted preview (`PrivateProfileResponseData`, omitting `user.id` and all profile detail fields); otherwise returns the full profile (`PublicProfileResponseData`).",
      parameters: [{ $ref: "#/components/parameters/UsernamePathParam" }],
      responses: {
        "200": {
          description: "Public/friend/owner full profile or private-profile redacted preview.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    oneOf: [
                      { $ref: "#/components/schemas/PublicProfileResponseData" },
                      { $ref: "#/components/schemas/PrivateProfileResponseData" },
                    ],
                  },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "User not found (or soft-deleted) or profile not found.",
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
