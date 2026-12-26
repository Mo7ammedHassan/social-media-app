import type { OpenAPIV3 } from "openapi-types";

export const parameters: Record<string, OpenAPIV3.ParameterObject> = {
  // --- Path Parameters ---
  UserIdPathParam: {
    name: "id",
    in: "path",
    required: true,
    description: "Target user's numeric ID.",
    schema: {
      type: "integer",
      minimum: 1,
      example: 12,
    },
  },
  UsernamePathParam: {
    name: "username",
    in: "path",
    required: true,
    description: "Target user's unique username slug (e.g., `john-doe-<publicId>`).",
    schema: {
      type: "string",
      minLength: 1,
      example: "john-doe-9f8e7d6c5b4a3210",
    },
  },
  GroupIdPathParam: {
    name: "groupId",
    in: "path",
    required: true,
    description: "Group numeric ID.",
    schema: {
      type: "integer",
      minimum: 1,
      example: 5,
    },
  },
  TargetUserIdPathParam: {
    name: "targetUserId",
    in: "path",
    required: true,
    description: "Target group member's numeric user ID.",
    schema: {
      type: "integer",
      minimum: 1,
      example: 18,
    },
  },
  TargetUseridLowerPathParam: {
    name: "targetUserid",
    in: "path",
    required: true,
    description:
      "Target group member's numeric user ID (exact Express route parameter name `:targetUserid`).",
    schema: {
      type: "integer",
      minimum: 1,
      example: 18,
    },
  },
  GroupJoinRequestIdPathParam: {
    name: "requestId",
    in: "path",
    required: true,
    description: "Group join request numeric ID.",
    schema: {
      type: "integer",
      minimum: 1,
      example: 24,
    },
  },
  PostIdPathParam: {
    name: "postId",
    in: "path",
    required: true,
    description: "Post numeric ID.",
    schema: {
      type: "integer",
      minimum: 1,
      example: 101,
    },
  },
  SourcePostIdPathParam: {
    name: "sourcePostId",
    in: "path",
    required: true,
    description: "Numeric ID of the existing post (normal or shared) being shared.",
    schema: {
      type: "integer",
      minimum: 1,
      example: 101,
    },
  },
  CommentIdPathParam: {
    name: "commentId",
    in: "path",
    required: true,
    description: "Comment (or reply) numeric ID.",
    schema: {
      type: "integer",
      minimum: 1,
      example: 305,
    },
  },
  NotificationIdPathParam: {
    name: "notificationId",
    in: "path",
    required: true,
    description: "Notification numeric ID.",
    schema: {
      type: "integer",
      minimum: 1,
      example: 42,
    },
  },

  // --- Query Parameters ---
  LimitQueryParam: {
    name: "limit",
    in: "query",
    required: false,
    description:
      "Maximum number of items per page (`parseCursorPaginationQuery`). Integer between `1` and `50`. Omitted or empty/whitespace-only defaults to `10`.",
    schema: {
      type: "integer",
      minimum: 1,
      maximum: 50,
      default: 10,
    },
  },
  CursorQueryParam: {
    name: "cursor",
    in: "query",
    required: false,
    description:
      "Positive integer cursor ID from a previous response's `nextCursor` (e.g., `42`). Leave blank for the first page; omitted or empty/whitespace-only starts from the beginning.",
    schema: {
      type: "integer",
      minimum: 1,
    },
  },
  LegacyLimitQueryParam: {
    name: "limit",
    in: "query",
    required: false,
    description:
      "Maximum number of items to return (parsed directly via `Number(req.query.limit) || 10` without `1..50` validation bounds).",
    schema: {
      type: "integer",
      default: 10,
    },
  },
  LegacyCursorQueryParam: {
    name: "cursor",
    in: "query",
    required: false,
    description:
      "Numeric cursor ID for the next page (e.g., `12`; parsed directly via `Number(req.query.cursor)` without `parseCursorPaginationQuery` validation). Leave blank for the first page.",
    schema: {
      type: "integer",
      minimum: 1,
    },
  },
  SearchQueryParam: {
    name: "q",
    in: "query",
    required: true,
    description: "Non-empty trimmed search query string (1 to 100 characters).",
    schema: {
      type: "string",
      minLength: 1,
      maxLength: 100,
      example: "john",
    },
  },
  ReactTypeQueryParam: {
    name: "reactType",
    in: "query",
    required: false,
    description:
      "Optional reaction type filter (e.g., `love`). Leave blank to return all reaction types.",
    schema: {
      type: "string",
      enum: ["love", "haha", "egg", "wow", "sad", "angry"],
    },
  },
  GroupPostStatusQueryParam: {
    name: "status",
    in: "query",
    required: false,
    description:
      "Filter group posts by moderation status. Defaults to `approved`. `pending` and `rejected` are restricted to group owners and admins.",
    schema: {
      type: "string",
      enum: ["approved", "pending", "rejected"],
      default: "approved",
    },
  },
  NotificationIsReadQueryParam: {
    name: "isRead",
    in: "query",
    required: false,
    description:
      "Optional boolean filter as query string (`\"true\"` or `\"false\"`, case-insensitive). Leave blank to return both read and unread notifications.",
    schema: {
      type: "string",
      enum: ["true", "false"],
    },
  },
};
