import type { OpenAPIV3 } from "openapi-types";

export const friendPaths: OpenAPIV3.PathsObject = {
  "/friends/requests/send/{id}": {
    post: {
      tags: ["Friends"],
      operationId: "sendFriendRequest",
      summary: "Send a friend request to another user",
      description:
        "Requires `BearerAuth`. Target `:id` is the recipient's `User.id`. Rejects self-requests (`400`), unknown users (`404`), existing `pending` (`400`) or `accepted` (`400`) relations, and re-sending by a previously `rejected` sender (`400`). If a `rejected` row exists where the current caller was the rejector (`friendId === senderId`), flips `userId`/`friendId` and resets status to `pending`. Emits `FRIEND_REQUEST_RECEIVED` notification.",
      parameters: [{ $ref: "#/components/parameters/UserIdPathParam" }],
      responses: {
        "201": {
          description: "Friend request sent.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "Friend request sent successfully",
              },
            },
          },
        },
        "400": {
          description: "Invalid ID, self-request, already pending, already friends, or previous request rejected.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              examples: {
                missingId: {
                  summary: "Invalid path ID",
                  value: { success: false, message: "Friend id is required" },
                },
                alreadyFriends: {
                  summary: "Already friends",
                  value: { status: "fail", message: "You are already friends" },
                },
                rejectedPreviously: {
                  summary: "Sender previously rejected",
                  value: { status: "fail", message: "Your previous request was rejected" },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Target user not found.",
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

  "/friends/requests/received": {
    get: {
      tags: ["Friends"],
      operationId: "listReceivedFriendRequests",
      summary: "List pending incoming friend requests",
      description:
        "Requires `BearerAuth`. Lists `pending` requests where `friendId === req.user.id`, ordered by `createdAt desc`. Uses legacy inline query parsing (`Number(req.query.limit) || 10`, `cursor` = `requestId` / `Friends.id`) without `hasMore` or `nextCursor`.",
      parameters: [
        { $ref: "#/components/parameters/LegacyLimitQueryParam" },
        { $ref: "#/components/parameters/LegacyCursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Array of received pending friend requests.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ReceivedFriendRequestItem" },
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

  "/friends/requests/sent": {
    get: {
      tags: ["Friends"],
      operationId: "listSentFriendRequests",
      summary: "List pending outgoing friend requests",
      description:
        "Requires `BearerAuth`. Lists `pending` requests where `userId === req.user.id`, ordered by `createdAt desc`. Uses legacy inline query parsing (`limit`, `cursor` = `requestId` / `Friends.id`) without `hasMore` or `nextCursor`.",
      parameters: [
        { $ref: "#/components/parameters/LegacyLimitQueryParam" },
        { $ref: "#/components/parameters/LegacyCursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Array of sent pending friend requests.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/SentFriendRequestItem" },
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

  "/friends/requests/accept/{id}": {
    patch: {
      tags: ["Friends"],
      operationId: "acceptFriendRequest",
      summary: "Accept a pending friend request",
      description:
        "Requires `BearerAuth`. Path `:id` is the **requester's `User.id`** (not `requestId`). Only the receiver (`friendship.friendId === req.user.id`) can accept; callers attempting to accept a request they sent receive `403`. Transitions `pending` -> `accepted` and emits `FRIEND_REQUEST_ACCEPTED` notification.",
      parameters: [{ $ref: "#/components/parameters/UserIdPathParam" }],
      responses: {
        "200": {
          description: "Friend request accepted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "Friend request accepted successfully",
              },
            },
          },
        },
        "400": {
          description: "Invalid friend ID, already friends, or no pending request found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: { status: "fail", message: "No pending friend request found" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or attempted to accept a request they sent.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "You cannot accept a friend request you sent" },
            },
          },
        },
        "404": {
          description: "Friend request record not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Friend request not found" },
            },
          },
        },
      },
    },
  },

  "/friends/requests/cancel/{id}": {
    delete: {
      tags: ["Friends"],
      operationId: "cancelSentFriendRequest",
      summary: "Cancel a sent pending friend request",
      description:
        "Requires `BearerAuth`. Path `:id` is the **target receiver's `User.id`**. Only the original sender (`userId === req.user.id`) of a `pending` request can cancel; hard-deletes the `Friends` row. Missing/non-pending/unauthorized requests return `400 \"Request not found\"`.",
      parameters: [{ $ref: "#/components/parameters/UserIdPathParam" }],
      responses: {
        "200": {
          description: "Friend request canceled.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "Friend request canceled successfully",
              },
            },
          },
        },
        "400": {
          description: "Invalid friend ID or pending request not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: { status: "fail", message: "Request not found" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/friends/requests/reject/{id}": {
    patch: {
      tags: ["Friends"],
      operationId: "rejectFriendRequest",
      summary: "Reject an incoming pending friend request",
      description:
        "Requires `BearerAuth`. Path `:id` is the **requester's `User.id`**. Only the receiver (`friendId === req.user.id`) can reject (`pending` -> `rejected`). Preserves the row so the original sender cannot re-send, while allowing the rejector to send a request back later.",
      parameters: [{ $ref: "#/components/parameters/UserIdPathParam" }],
      responses: {
        "200": {
          description: "Friend request rejected.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "request rejected successfully",
              },
            },
          },
        },
        "400": {
          description: "Invalid friend ID, already accepted, or already rejected.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: { status: "fail", message: "This request is already rejected" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or attempted to reject a request they sent.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "You cannot reject a request you sent. Use cancel instead",
              },
            },
          },
        },
        "404": {
          description: "Request not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Request not found" },
            },
          },
        },
      },
    },
  },

  "/friends/{id}": {
    delete: {
      tags: ["Friends"],
      operationId: "deleteFriendship",
      summary: "Unfriend an accepted friend",
      description:
        "Requires `BearerAuth`. Path `:id` is the friend's `User.id`. Symmetric: either party in an `accepted` friendship can remove it (hard-deletes the `Friends` row).",
      parameters: [{ $ref: "#/components/parameters/UserIdPathParam" }],
      responses: {
        "200": {
          description: "Friendship deleted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "Friendship deleted successfully",
              },
            },
          },
        },
        "400": {
          description: "Invalid friend ID, or relationship is `pending`/`rejected` instead of `accepted`.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: {
                status: "fail",
                message: "Cannot unfriend. The friendship request is still pending",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Friendship or record not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Friendship or record not found" },
            },
          },
        },
      },
    },
  },

  "/friends/status/{id}": {
    get: {
      tags: ["Friends"],
      operationId: "getFriendshipStatus",
      summary: "Get the friendship record between the caller and another user",
      description:
        "Requires `BearerAuth`. Path `:id` is the other user's `User.id`. Returns `{ success: true, data: { friendshipStatus: FriendshipRecord | null } }` (symmetric lookup). Directionality can be derived from `userId` (sender) and `friendId` (receiver).",
      parameters: [{ $ref: "#/components/parameters/UserIdPathParam" }],
      responses: {
        "200": {
          description: "Friendship record or `null` when no relationship exists.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/FriendshipStatusResponse" },
            },
          },
        },
        "400": {
          description: "Invalid friend ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid friend ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/friends/list": {
    get: {
      tags: ["Friends"],
      operationId: "listFriends",
      summary: "List accepted friends of the authenticated user",
      description:
        "Requires `BearerAuth`. Returns `accepted` friends for `req.user.id` using legacy inline query parsing (`limit`, `cursor`). Note: items return the friend's `User.id` as `id`, while the underlying Prisma query applies `cursor` to `Friends.id`.",
      parameters: [
        { $ref: "#/components/parameters/LegacyLimitQueryParam" },
        { $ref: "#/components/parameters/LegacyCursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Array of accepted friends.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/FriendUserSummary" },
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
};
