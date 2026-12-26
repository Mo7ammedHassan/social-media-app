import type { OpenAPIV3 } from "openapi-types";

export const postPaths: OpenAPIV3.PathsObject = {
  "/post/feed": {
    get: {
      tags: ["Posts & Feed"],
      operationId: "getHomeFeed",
      summary: "Get the authenticated user's home feed",
      description:
        "Requires `BearerAuth`. Aggregates approved, non-deleted posts from self, active groups, and accepted friends, then filters private groups, `isPrivate` posts, and deleted/private shared roots via `filterFeed`. Note: uses `\"status\": \"success\"` envelope (no `hasMore` field).",
      parameters: [
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Home feed posts.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["status", "results", "data"],
                properties: {
                  status: { type: "string", enum: ["success"], example: "success" },
                  results: { type: "integer", example: 10 },
                  data: {
                    type: "object",
                    required: ["posts", "nextCursor"],
                    properties: {
                      posts: {
                        type: "array",
                        items: { $ref: "#/components/schemas/FullPostWithRelations" },
                      },
                      nextCursor: { type: "integer", nullable: true, example: 101 },
                    },
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Invalid `limit` or `cursor`.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "Limit must be an integer between 1 and 50" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/post/user/{username}": {
    get: {
      tags: ["Posts & Feed"],
      operationId: "getUserTimeline",
      summary: "Get a user's timeline posts by username",
      description:
        "Requires `BearerAuth`. Returns approved non-group posts (`groupId: null`, `deletedAt: null`) authored by `:username`. Rejects non-friends with `403` when `targetUser.profile.isPrivate === true`; includes `isPrivate: true` (Only Me) posts only for the owner; applies `filterFeed` to shared posts.",
      parameters: [
        { $ref: "#/components/parameters/UsernamePathParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "User timeline posts.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "results", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  results: { type: "integer", example: 5 },
                  data: {
                    type: "object",
                    required: ["posts", "nextCursor"],
                    properties: {
                      posts: {
                        type: "array",
                        items: { $ref: "#/components/schemas/FullPostWithRelations" },
                      },
                      nextCursor: { type: "integer", nullable: true, example: 88 },
                    },
                  },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or target user's profile is private and caller is not a friend.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "This profile is private" },
            },
          },
        },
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
  },

  "/post/saved": {
    get: {
      tags: ["Saved Posts"],
      operationId: "listSavedPosts",
      summary: "List the authenticated user's saved posts",
      description:
        "Requires `BearerAuth`. Keyset-paginated (`cursor` = `savedId`, ordered by `SavedPosts.createdAt desc, id desc`). Enforces visibility via SQL push-down; deleted posts or shares whose root post was deleted are returned as unavailable placeholders (`isUnavailable: true`, `post: null`).",
      parameters: [
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated saved posts.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "results", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  results: { type: "integer", example: 2 },
                  data: {
                    type: "object",
                    required: ["savedPosts", "nextCursor", "hasMore"],
                    properties: {
                      savedPosts: {
                        type: "array",
                        items: { $ref: "#/components/schemas/SavedPostItem" },
                      },
                      nextCursor: { type: "integer", nullable: true, example: 34 },
                      hasMore: { type: "boolean", example: false },
                    },
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Invalid `limit` or `cursor`.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid cursor is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/post/{postId}/save": {
    post: {
      tags: ["Saved Posts"],
      operationId: "savePost",
      summary: "Save (bookmark) a post",
      description:
        "Requires `BearerAuth`. Post must be active (`404`), `status === \"approved\"` (`403`), and visible via `canViewPost` (`403`). Idempotent: returns `201` on first save and `200` if already saved.",
      parameters: [{ $ref: "#/components/parameters/PostIdPathParam" }],
      responses: {
        "200": {
          description: "Post was already saved.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SavePostResponse" },
              example: {
                success: true,
                message: "Post already saved",
                data: { savedId: 33, postId: 101, savedAt: "2026-12-17T18:00:00.000Z" },
              },
            },
          },
        },
        "201": {
          description: "Post saved for the first time.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SavePostResponse" },
            },
          },
        },
        "400": {
          description: "Invalid post ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid post ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Not approved or caller cannot view this post.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "You are not allowed to save this post" },
            },
          },
        },
        "404": {
          description: "Post not found or deleted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Post not found or deleted" },
            },
          },
        },
      },
    },
    delete: {
      tags: ["Saved Posts"],
      operationId: "unsavePost",
      summary: "Remove a post from saved posts",
      description:
        "Requires `BearerAuth`. Idempotent: removes the caller's `SavedPosts` entry for `:postId` if present without checking post existence or visibility.",
      parameters: [{ $ref: "#/components/parameters/PostIdPathParam" }],
      responses: {
        "200": {
          description: "Post unsaved successfully.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: { success: true, message: "Post unsaved successfully" },
            },
          },
        },
        "400": {
          description: "Invalid post ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid post ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/post/create-without-image": {
    post: {
      tags: ["Posts & Feed"],
      operationId: "createTextPost",
      summary: "Create a personal text-only post",
      description:
        "Requires `BearerAuth`. Creates a personal `normal` post (`groupId: null`, `status: \"approved\"`). `content` is required and trimmed.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateTextPostRequest" },
          },
        },
      },
      responses: {
        "201": {
          description: "Post created successfully.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Post created successfully" },
                  data: { $ref: "#/components/schemas/PostWithImages" },
                },
              },
            },
          },
        },
        "400": {
          description: "Missing/empty `content` or invalid `isPrivate` value.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "Content is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/post/create": {
    post: {
      tags: ["Posts & Feed"],
      operationId: "createPost",
      summary: "Create a personal or group post with optional images",
      description:
        "Requires `BearerAuth`. Supports `multipart/form-data` (up to 30 files in `images`) or `application/json`. Must provide non-empty `content` or at least one image. When `groupId` is provided: `isPrivate` cannot be set (`400`), moderation status is computed by `resolveGroupPostStatus`, and `GROUP_POST_PENDING` is emitted if `pending`.",
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", example: "Check out these photos!" },
                groupId: {
                  type: "integer",
                  minimum: 1,
                  nullable: true,
                  description: "Optional group ID (empty string or omitted creates a personal post).",
                },
                isPrivate: {
                  type: "boolean",
                  default: false,
                  description: "Personal posts only; rejected with `400` if `groupId` is set.",
                },
                images: {
                  type: "array",
                  maxItems: 30,
                  items: { type: "string", format: "binary" },
                  description: "Up to 30 image files (`upload.array(\"images\", 30)`).",
                },
              },
            },
          },
          "application/json": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", example: "New personal update" },
                groupId: { type: "integer", minimum: 1, nullable: true },
                isPrivate: { type: "boolean", default: false },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Post created successfully.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Post created successfully" },
                  data: { $ref: "#/components/schemas/PostWithImages" },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Target group not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Group not found" },
            },
          },
        },
      },
    },
  },

  "/post/{sourcePostId}/share": {
    post: {
      tags: ["Posts & Feed"],
      operationId: "sharePost",
      summary: "Share an existing post to personal timeline or a group",
      description:
        "Requires `BearerAuth`. Validates optional body with `createShareSchema` (`.strict()`). Flattens share chains using dual relations (`parentPostId` = root post, `sharedFromPostId` = immediate shared source when resharing a share). Rejects non-approved posts, broken chains, unviewable posts, and posts from `isPrivate` posts, private profiles, or private groups (`403`). Atomically increments `root.shareCount` and emits `POST_SHARED` (plus `GROUP_POST_PENDING` if pending in a group).",
      parameters: [{ $ref: "#/components/parameters/SourcePostIdPathParam" }],
      requestBody: {
        required: false,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/SharePostRequest" },
            example: { commentOnPost: "Worth reading!" },
          },
        },
      },
      responses: {
        "201": {
          description: "Post shared successfully.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Post shared successfully" },
                  data: { $ref: "#/components/schemas/PostScalar" },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Not approved, not viewable, private source/profile/group, or cannot post in target group.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Posts from private profiles or groups cannot be shared",
              },
            },
          },
        },
        "404": {
          description: "Source post or target group not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Source post not found" },
            },
          },
        },
      },
    },
  },

  "/post/{postId}/comments": {
    post: {
      tags: ["Comments & Replies"],
      operationId: "createComment",
      summary: "Add a top-level comment to a post",
      description:
        "Requires `BearerAuth`. Post must exist (`404`), be `approved` (`403`), and pass `canViewPost` (`403`). Accepts `multipart/form-data` (`content` and/or single `image`) or `application/json`. At least non-empty trimmed `content` (max 5000 chars) or `image` is required. Atomically increments `Post.commentCount` and emits `POST_COMMENT`.",
      parameters: [{ $ref: "#/components/parameters/PostIdPathParam" }],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", maxLength: 5000, nullable: true },
                image: { type: "string", format: "binary" },
              },
            },
          },
          "application/json": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", maxLength: 5000, example: "Nice post!" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Comment created.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Comment created successfully" },
                  data: { $ref: "#/components/schemas/CommentWithRelations" },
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
    get: {
      tags: ["Comments & Replies"],
      operationId: "listPostComments",
      summary: "List top-level comments on a post",
      description:
        "Requires `BearerAuth`. Post must exist (`404`) and pass `canViewPost` (`403`). Returns top-level comments (`parentCommentId: null`) in two buckets: the caller's own comments first (`createdAt asc, id asc`), then other users' comments (`createdAt asc, id asc`).",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated top-level comments.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "results", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  results: { type: "integer", example: 3 },
                  data: {
                    type: "object",
                    required: ["comments", "nextCursor", "hasMore"],
                    properties: {
                      comments: {
                        type: "array",
                        items: { $ref: "#/components/schemas/CommentWithRelations" },
                      },
                      nextCursor: { type: "integer", nullable: true, example: null },
                      hasMore: { type: "boolean", example: false },
                    },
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
  },

  "/post/{postId}/comments/{commentId}": {
    patch: {
      tags: ["Comments & Replies"],
      operationId: "updateComment",
      summary: "Update a comment or reply",
      description:
        "Requires `BearerAuth`. Comment author ONLY (`403` otherwise); post must be active & `approved` and pass `canViewPost`. Supports updating `content`, uploading a new `image`, or setting `removeImage: true` (cannot upload `image` and set `removeImage: true` simultaneously). Updated comment must still retain non-empty `content` or an image.",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/CommentIdPathParam" },
      ],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", maxLength: 5000 },
                removeImage: { type: "boolean" },
                image: { type: "string", format: "binary" },
              },
            },
          },
          "application/json": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", maxLength: 5000, example: "Edited comment" },
                removeImage: { type: "boolean", example: false },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Comment updated.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Comment updated successfully" },
                  data: { $ref: "#/components/schemas/CommentWithRelations" },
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
      tags: ["Comments & Replies"],
      operationId: "deleteComment",
      summary: "Delete a comment or reply (and all nested replies)",
      description:
        "Requires `BearerAuth`. Post must be active (`404`) and `approved` (`403`). Allowed for the comment author, post author, or active `owner`/`admin` of the post's group. Cascade-deletes all descendant replies, decrements `Post.commentCount` (and `parentComment.replyCount` if a reply), and removes associated image files.",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/CommentIdPathParam" },
      ],
      responses: {
        "200": {
          description: "Comment and descendants deleted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DeleteCommentResponse" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },

  "/post/{postId}/comments/{commentId}/replies": {
    post: {
      tags: ["Comments & Replies"],
      operationId: "createCommentReply",
      summary: "Reply to a comment or nested reply",
      description:
        "Requires `BearerAuth`. Post must be active (`404`), `approved` (`403`), and pass `canViewPost` (`403`); parent comment must belong to `:postId` (`404`). Supports arbitrary reply depth. Atomically increments `Post.commentCount` and `parentComment.replyCount` and emits `COMMENT_REPLY`.",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/CommentIdPathParam" },
      ],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", maxLength: 5000, nullable: true },
                image: { type: "string", format: "binary" },
              },
            },
          },
          "application/json": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", maxLength: 5000, example: "I agree!" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Reply created.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Reply created successfully" },
                  data: { $ref: "#/components/schemas/CommentWithRelations" },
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
    get: {
      tags: ["Comments & Replies"],
      operationId: "listCommentReplies",
      summary: "List direct replies to a comment",
      description:
        "Requires `BearerAuth`. Post must exist (`404`) and pass `canViewPost` (`403`); parent comment must belong to `:postId` (`404`). Returns direct replies ordered by `createdAt asc, id asc`.",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/CommentIdPathParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated direct replies.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "results", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  results: { type: "integer", example: 2 },
                  data: {
                    type: "object",
                    required: ["replies", "nextCursor", "hasMore"],
                    properties: {
                      replies: {
                        type: "array",
                        items: { $ref: "#/components/schemas/CommentWithRelations" },
                      },
                      nextCursor: { type: "integer", nullable: true, example: null },
                      hasMore: { type: "boolean", example: false },
                    },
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
  },

  "/post/{postId}/reacts": {
    post: {
      tags: ["Reactions"],
      operationId: "togglePostReaction",
      summary: "Add, change, or toggle off a reaction on a post",
      description:
        "Requires `BearerAuth`. Post must be active (`404`), `approved` (`403`), and pass `canViewPost` (`403`). Validates `toggleReactSchema` (`.strict()`). Adds reaction (`201`, `action: \"added\"`), updates reaction if type differs (`200`, `action: \"updated\"`), or removes reaction if same type is sent (`200`, `action: \"removed\"`), atomically updating denormalized counters and emitting `POST_REACT` on add/update.",
      parameters: [{ $ref: "#/components/parameters/PostIdPathParam" }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ToggleReactRequest" },
            example: { reactType: "love" },
          },
        },
      },
      responses: {
        "200": {
          description: "Existing reaction updated or toggled off.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ToggleReactResponse" },
            },
          },
        },
        "201": {
          description: "New reaction added.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ToggleReactResponse" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": { $ref: "#/components/responses/ConflictError" },
        "500": { $ref: "#/components/responses/InternalServerError" },
      },
    },
    get: {
      tags: ["Reactions"],
      operationId: "listPostReactions",
      summary: "List reactions on a post",
      description:
        "Requires `BearerAuth`. Post must exist (`404`) and pass `canViewPost` (`403`). Ordered by `React.id desc`. Returns paginated `reacts`, aggregate `counts`, and the caller's `myReaction`.",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/ReactTypeQueryParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated post reactions and counts.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ListReactsResponse" },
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
      tags: ["Reactions"],
      operationId: "removePostReaction",
      summary: "Remove the caller's reaction from a post",
      description:
        "Requires `BearerAuth`. Idempotent removal on an active, approved, viewable post; atomically decrements the corresponding counter.",
      parameters: [{ $ref: "#/components/parameters/PostIdPathParam" }],
      responses: {
        "200": {
          description: "Reaction removed or none existed.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RemoveReactResponse" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": { $ref: "#/components/responses/ConflictError" },
        "500": { $ref: "#/components/responses/InternalServerError" },
      },
    },
  },

  "/post/{postId}/comments/{commentId}/reacts": {
    post: {
      tags: ["Reactions"],
      operationId: "toggleCommentReaction",
      summary: "Add, change, or toggle off a reaction on a comment or reply",
      description:
        "Requires `BearerAuth`. Post must be active (`404`), `approved` (`403`), and pass `canViewPost` (`403`); comment must belong to `:postId` (`404`). Validates `toggleReactSchema` (`.strict()`). Emits `COMMENT_REACT` on add/update.",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/CommentIdPathParam" },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ToggleReactRequest" },
            example: { reactType: "haha" },
          },
        },
      },
      responses: {
        "200": {
          description: "Existing comment reaction updated or toggled off.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ToggleReactResponse" },
            },
          },
        },
        "201": {
          description: "New comment reaction added.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ToggleReactResponse" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": { $ref: "#/components/responses/ConflictError" },
        "500": { $ref: "#/components/responses/InternalServerError" },
      },
    },
    get: {
      tags: ["Reactions"],
      operationId: "listCommentReactions",
      summary: "List reactions on a comment or reply",
      description:
        "Requires `BearerAuth`. Post must exist (`404`) and pass `canViewPost` (`403`); comment must belong to `:postId` (`404`). Ordered by `React.id desc`.",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/CommentIdPathParam" },
        { $ref: "#/components/parameters/ReactTypeQueryParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated comment reactions and counts.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ListReactsResponse" },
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
      tags: ["Reactions"],
      operationId: "removeCommentReaction",
      summary: "Remove the caller's reaction from a comment or reply",
      description:
        "Requires `BearerAuth`. Idempotent removal on a comment belonging to an active, approved, viewable post.",
      parameters: [
        { $ref: "#/components/parameters/PostIdPathParam" },
        { $ref: "#/components/parameters/CommentIdPathParam" },
      ],
      responses: {
        "200": {
          description: "Comment reaction removed or none existed.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RemoveReactResponse" },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": { $ref: "#/components/responses/ConflictError" },
        "500": { $ref: "#/components/responses/InternalServerError" },
      },
    },
  },

  "/post/{postId}": {
    get: {
      tags: ["Posts & Feed"],
      operationId: "getPostById",
      summary: "Get a single post by ID",
      description:
        "Requires `BearerAuth`. Post must exist and not be soft-deleted (`404`), and recursive `canViewPost(currentUserId, postId)` must return `true` (`403` otherwise).",
      parameters: [{ $ref: "#/components/parameters/PostIdPathParam" }],
      responses: {
        "200": {
          description: "Full post with author, images, group, and share context.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: { $ref: "#/components/schemas/FullPostWithRelations" },
                },
              },
            },
          },
        },
        "400": {
          description: "Invalid post ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid post ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or not allowed to view this post.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "You can't view this post" },
            },
          },
        },
        "404": {
          description: "Post not found or deleted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Post not found or deleted" },
            },
          },
        },
      },
    },
    patch: {
      tags: ["Posts & Feed"],
      operationId: "updatePost",
      summary: "Update a normal or shared post",
      description:
        "Requires `BearerAuth`. Allowed for the post author or an active `owner`/`admin` of the post's group (`403` otherwise). Normal posts support `content`, `isPrivate` (personal posts only), `imageIds` (JSON-encoded string array of retained image IDs in desired order), and up to 30 uploaded `images`. Shared posts (`type === \"shared\"`) can ONLY update `commentOnPost` or `isPrivate` (personal posts only).",
      parameters: [{ $ref: "#/components/parameters/PostIdPathParam" }],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", description: "Normal posts only." },
                commentOnPost: {
                  type: "string",
                  maxLength: 5000,
                  nullable: true,
                  description: "Shared posts only.",
                },
                isPrivate: {
                  type: "boolean",
                  description: "Personal posts only; rejected with `400` on group posts.",
                },
                imageIds: {
                  type: "string",
                  description:
                    "Normal posts only. JSON-encoded string of an integer array (e.g. `\"[10,12]\"`) representing retained `Image.id` values in order; `\"[]\"` removes all existing images.",
                  example: "[10, 12]",
                },
                images: {
                  type: "array",
                  maxItems: 30,
                  items: { type: "string", format: "binary" },
                  description: "Normal posts only. New images appended after `imageIds`.",
                },
              },
            },
          },
          "application/json": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", example: "Updated post text" },
                commentOnPost: { type: "string", maxLength: 5000, nullable: true },
                isPrivate: { type: "boolean" },
                imageIds: {
                  type: "string",
                  description: "Must be a JSON-encoded string even in JSON payloads (e.g. `\"[10]\"`).",
                },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Post updated (`PostWithImages` for normal posts, `PostScalar` for shared posts).",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Post updated successfully" },
                  data: {
                    oneOf: [
                      { $ref: "#/components/schemas/PostWithImages" },
                      { $ref: "#/components/schemas/PostScalar" },
                    ],
                  },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Post not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Post not found" },
            },
          },
        },
      },
    },
    delete: {
      tags: ["Posts & Feed"],
      operationId: "softDeletePost",
      summary: "Soft-delete a post",
      description:
        "Requires `BearerAuth`. Allowed for the post author or an active `owner`/`admin` of the post's group (`403` otherwise). Sets `Post.deletedAt = now`.",
      parameters: [{ $ref: "#/components/parameters/PostIdPathParam" }],
      responses: {
        "200": {
          description: "Post soft-deleted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: { success: true, message: "Post deleted successfully" },
            },
          },
        },
        "400": {
          description: "Invalid post ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid post ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or not allowed to delete this post.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "You are not allowed to delete this post" },
            },
          },
        },
        "404": {
          description: "Post not found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Post not found" },
            },
          },
        },
      },
    },
  },
};
