import type { OpenAPIV3 } from "openapi-types";

export const groupPaths: OpenAPIV3.PathsObject = {
  "/group/my-groups": {
    get: {
      tags: ["Groups"],
      operationId: "listMyGroups",
      summary: "List groups the authenticated user belongs to",
      description:
        "Requires `BearerAuth`. Returns active memberships (`leavedAt: null`) ordered by `MembersOfGroup.id desc` using `parseCursorPaginationQuery` (`limit` 1..50 default 10, `cursor` = `membershipId`).",
      parameters: [
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated list of the caller's groups.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "object",
                    required: ["groups", "nextCursor", "hasMore"],
                    properties: {
                      groups: {
                        type: "array",
                        items: { $ref: "#/components/schemas/MyGroupItem" },
                      },
                      nextCursor: { type: "integer", nullable: true, example: 14 },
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
      },
    },
  },

  "/group/search": {
    get: {
      tags: ["Groups"],
      operationId: "searchGroups",
      summary: "Search groups by name or description",
      description:
        "Requires `BearerAuth`. Case-insensitive substring search across all groups (both public and private) matching `name` or `description`, ordered by `Group.id desc`. Includes caller's `membershipRole` and `joinRequestStatus`.",
      parameters: [
        { $ref: "#/components/parameters/SearchQueryParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated matching groups.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "object",
                    required: ["groups", "nextCursor", "hasMore"],
                    properties: {
                      groups: {
                        type: "array",
                        items: { $ref: "#/components/schemas/GroupSearchItem" },
                      },
                      nextCursor: { type: "integer", nullable: true, example: 5 },
                      hasMore: { type: "boolean", example: false },
                    },
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Missing/invalid `q`, `limit`, or `cursor`.",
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

  "/group/create": {
    post: {
      tags: ["Groups"],
      operationId: "createGroup",
      summary: "Create a new group",
      description:
        "Requires `BearerAuth`. Creates a group and adds the creator as `owner`. Uses `upload.single(\"cover\")` middleware. Implementation notes: (1) controller reads `req.files` instead of `req.file`, so uploaded `cover` files are currently ignored; (2) no boolean string coercion is applied, so `isOpen`/`isPrivate` sent as strings in `multipart/form-data` trigger Prisma validation errors (`application/json` works cleanly); (3) success response returns literal `\"message\": \"Post created successfully\"`.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string", example: "TypeScript Developers" },
                description: { type: "string", example: "A community for TS engineers." },
                rules: { type: "string", example: "Be respectful." },
                isOpen: { type: "boolean", default: true, example: true },
                isPrivate: { type: "boolean", default: false, example: false },
              },
            },
          },
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string", example: "TypeScript Developers" },
                description: { type: "string" },
                rules: { type: "string" },
                isOpen: { type: "boolean" },
                isPrivate: { type: "boolean" },
                cover: {
                  type: "string",
                  format: "binary",
                  description: "Multer field `cover` (currently ignored because controller reads `req.files`).",
                },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Group created successfully.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Post created successfully" },
                  data: { $ref: "#/components/schemas/GroupCreatedData" },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/group/{groupId}": {
    patch: {
      tags: ["Groups"],
      operationId: "updateGroup",
      summary: "Update group settings or cover image",
      description:
        "Requires `BearerAuth`. Restricted to active `owner` or `admin` members (`403` otherwise). Validates `updateGroupSchema` (`.strict()`, rejects unknown keys; coerces boolean strings `\"true\"`/`\"false\"` in multipart requests). Cover uploads (`cover` field) must be JPEG/PNG/WEBP/GIF <= 5MB and cannot be combined with `removeCover: true`.",
      parameters: [{ $ref: "#/components/parameters/GroupIdPathParam" }],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                name: { type: "string", minLength: 1, maxLength: 100 },
                description: { type: "string", maxLength: 1000, nullable: true },
                rules: { type: "string", maxLength: 2000, nullable: true },
                isOpen: { type: "boolean" },
                isPrivate: { type: "boolean" },
                canAnyOneWritePost: { type: "boolean" },
                removeCover: {
                  type: "boolean",
                  description: "Set `true` to remove the existing cover. Mutually exclusive with uploading `cover`.",
                },
                cover: {
                  type: "string",
                  format: "binary",
                  description: "New group cover image (JPEG, PNG, WEBP, GIF; max 5MB).",
                },
              },
            },
          },
          "application/json": {
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {
                name: { type: "string", minLength: 1, maxLength: 100, example: "TS & Node Engineers" },
                description: { type: "string", maxLength: 1000, nullable: true },
                rules: { type: "string", maxLength: 2000, nullable: true },
                isOpen: { type: "boolean", example: false },
                isPrivate: { type: "boolean", example: true },
                canAnyOneWritePost: { type: "boolean", example: true },
                removeCover: { type: "boolean", example: false },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Group updated successfully.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Group updated successfully" },
                  data: {
                    type: "object",
                    required: ["group"],
                    properties: {
                      group: { $ref: "#/components/schemas/GroupUpdatedData" },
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
          description: "Caller is blocked or not a group owner/admin.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Only group owners and admins can update group settings",
              },
            },
          },
        },
        "404": {
          description: "Group not found.",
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

  "/group/{groupId}/group-details": {
    get: {
      tags: ["Groups"],
      operationId: "getGroupDetails",
      summary: "Get detailed group metadata, owner, and admins",
      description:
        "Requires `BearerAuth`. Accessible to any authenticated user (no `isPrivate` restriction). Returns the group details object directly without a `{ success, data }` envelope.",
      parameters: [{ $ref: "#/components/parameters/GroupIdPathParam" }],
      responses: {
        "200": {
          description: "Group details object.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/GroupDetailsResponse" },
            },
          },
        },
        "400": {
          description: "Invalid group ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid group ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Group not found.",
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

  "/group/{groupId}/discover-members": {
    get: {
      tags: ["Groups"],
      operationId: "discoverGroupMembers",
      summary: "List active members of a group",
      description:
        "Requires `BearerAuth`. Public groups (`isPrivate: false`) can be browsed by any authenticated user; private groups (`isPrivate: true`) require active membership (`leavedAt: null`). Uses legacy inline `limit`/`cursor` parsing and returns `{ result, cursor }` directly without a `{ success, data }` wrapper.",
      parameters: [
        { $ref: "#/components/parameters/GroupIdPathParam" },
        { $ref: "#/components/parameters/LegacyLimitQueryParam" },
        { $ref: "#/components/parameters/LegacyCursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "List of active group members.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/GroupDiscoverMembersResponse" },
            },
          },
        },
        "400": {
          description: "Invalid group ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid group ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or not a member of this private group.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "You are not a member of this group" },
            },
          },
        },
        "404": {
          description: "Group not found.",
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

  "/group/{groupId}/update-role/{targetUserid}": {
    patch: {
      tags: ["Groups"],
      operationId: "updateGroupMemberRole",
      summary: "Update a group member's role to admin or member",
      description:
        "Requires `BearerAuth`. Restricted to active group `owner` (note: non-owners receive `400 \"You are not a owner of this group\"`). Express path param is `:targetUserid` (lowercase `i`). Only `\"admin\"` or `\"member\"` are accepted (use transfer-ownership for `\"owner\"`). Emits `GROUP_ROLE_UPDATED` notification.",
      parameters: [
        { $ref: "#/components/parameters/GroupIdPathParam" },
        { $ref: "#/components/parameters/TargetUseridLowerPathParam" },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateGroupRoleRequest" },
            example: { role: "admin" },
          },
        },
      },
      responses: {
        "200": {
          description: "Member role updated.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data", "message"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "object",
                    required: ["count"],
                    properties: { count: { type: "integer", example: 1 } },
                  },
                  message: { type: "string", example: "Role updated successfully" },
                },
              },
            },
          },
        },
        "400": {
          description: "Invalid IDs, invalid role, caller is not the owner, or target already holds that role.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: { status: "fail", message: "You are not a owner of this group" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Group not found or target user is not a member.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "User not found or not a member in this group",
              },
            },
          },
        },
      },
    },
  },

  "/group/{groupId}/transfer-ownership/{targetUserId}": {
    patch: {
      tags: ["Groups"],
      operationId: "transferGroupOwnership",
      summary: "Transfer group ownership to another active member",
      description:
        "Requires `BearerAuth`. Restricted to the active group `owner` (`403` otherwise). Atomically demotes the current owner to `admin` and promotes `targetUserId` (active member, `targetUserId !== currentUserId`) to `owner`, rolling back if the target leaves mid-transaction. Emits `GROUP_ROLE_UPDATED` notification.",
      parameters: [
        { $ref: "#/components/parameters/GroupIdPathParam" },
        { $ref: "#/components/parameters/TargetUserIdPathParam" },
      ],
      responses: {
        "200": {
          description: "Group ownership transferred.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "Group ownership transferred successfully",
              },
            },
          },
        },
        "400": {
          description: "Invalid IDs or self-transfer attempt.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "You are already the owner of this group",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or not the group owner.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Only the group owner can transfer ownership",
              },
            },
          },
        },
        "404": {
          description: "Group not found or target user is not an active member.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Target user is not an active member of this group",
              },
            },
          },
        },
      },
    },
  },

  "/group/{groupId}/members/{targetUserId}": {
    delete: {
      tags: ["Groups"],
      operationId: "removeGroupMember",
      summary: "Remove (kick) a member from a group",
      description:
        "Requires `BearerAuth`. Role hierarchy: `owner` can remove `admin` or `member`; `admin` can remove `member` only (cannot remove `owner` or another `admin`); `member`/non-members are rejected with `403`. Self-removal is rejected with `400` (use `/group/{groupId}/leave`). Soft-deletes membership by setting `leavedAt`.",
      parameters: [
        { $ref: "#/components/parameters/GroupIdPathParam" },
        { $ref: "#/components/parameters/TargetUserIdPathParam" },
      ],
      responses: {
        "200": {
          description: "Member removed from group.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "Member removed from group successfully",
              },
            },
          },
        },
        "400": {
          description: "Invalid IDs or attempting to remove self.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Use leave group to exit the group" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Insufficient group role (`owner`/`admin` required, or admin removing admin/owner).",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "Only the group owner can remove an admin",
              },
            },
          },
        },
        "404": {
          description: "Group not found or member not found in group.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Member not found in this group" },
            },
          },
        },
      },
    },
  },

  "/group/{groupId}/leave": {
    delete: {
      tags: ["Groups"],
      operationId: "leaveGroup",
      summary: "Leave a group",
      description:
        "Requires `BearerAuth`. Soft-leaves membership (`leavedAt = now`) for active `admin` or `member` users. Group `owner` cannot leave without transferring ownership first (`400`). Non-members receive `400`.",
      parameters: [{ $ref: "#/components/parameters/GroupIdPathParam" }],
      responses: {
        "200": {
          description: "Left group successfully.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: { success: true, message: "Group left successfully" },
            },
          },
        },
        "400": {
          description: "Invalid group ID, caller is not a member, or caller is the group owner.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: {
                status: "fail",
                message: "You can't leave this group because you are the owner if you want leave you can Transfer ownership",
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

  "/group/{groupId}/posts/create": {
    post: {
      tags: ["Group Posts"],
      operationId: "createGroupPost",
      summary: "Create a post inside a group",
      description:
        "Requires `BearerAuth`. Accepts `multipart/form-data` (`content` and/or up to 30 `images` files) or `application/json` (`content`). `resolveGroupPostStatus` determines moderation status: `owner`/`admin` -> `approved`; `member` -> `approved` if `canAnyOneWritePost` else `pending`; non-member -> `403` if `isPrivate || !canAnyOneWritePost`, else `pending`. Emits `GROUP_POST_PENDING` to owners/admins when `pending`.",
      parameters: [{ $ref: "#/components/parameters/GroupIdPathParam" }],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                content: { type: "string", example: "Welcome to our group!" },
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
              required: ["content"],
              properties: {
                content: { type: "string", example: "Welcome to our group!" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Group post created.",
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
          description: "Invalid group ID, non-string content, or neither content nor images supplied.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: {
                success: false,
                message: "Post content or at least one image is required",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or not allowed to post in this group.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "You are not allowed to post in this group",
              },
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },

  "/group/{groupId}/posts/list": {
    get: {
      tags: ["Group Posts"],
      operationId: "listGroupPosts",
      summary: "List posts in a group filtered by moderation status",
      description:
        "Requires `BearerAuth`. `status` defaults to `approved`. Viewing `pending` or `rejected` posts requires active `owner` or `admin` role (`403` otherwise). Viewing `approved` posts in a private group (`isPrivate: true`) requires active membership (`403` otherwise). Returns scalar `Post` rows ordered by `createdAt desc, id desc`.",
      parameters: [
        { $ref: "#/components/parameters/GroupIdPathParam" },
        { $ref: "#/components/parameters/GroupPostStatusQueryParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "List of group posts.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data", "nextCursor"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/PostScalar" },
                  },
                  nextCursor: {
                    type: "integer",
                    nullable: true,
                    description: "ID of the last returned post when non-empty, else `null`.",
                    example: 101,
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

  "/group/{groupId}/posts/{postId}/status": {
    patch: {
      tags: ["Group Posts"],
      operationId: "moderateGroupPostStatus",
      summary: "Approve or reject a pending group post",
      description:
        "Requires `BearerAuth`. Restricted to active `owner` or `admin` members (checked before revealing post existence). Validates `updateGroupPostStatusSchema` (`.strict()`, `status: \"approved\" | \"rejected\"`). Atomically transitions a `pending` post and emits `GROUP_POST_APPROVED` or `GROUP_POST_REJECTED` to the post author.",
      parameters: [
        { $ref: "#/components/parameters/GroupIdPathParam" },
        { $ref: "#/components/parameters/PostIdPathParam" },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateGroupPostStatusRequest" },
            example: { status: "approved" },
          },
        },
      },
      responses: {
        "200": {
          description: "Group post moderated.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Post approved successfully" },
                  data: { $ref: "#/components/schemas/GroupPostReviewData" },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/BadRequestError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or lacks moderator permission in this group.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "You do not have permission to review posts in this group",
              },
            },
          },
        },
        "404": {
          description: "Group or post not found in this group.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Post not found in this group" },
            },
          },
        },
        "409": {
          description: "Post is already approved/rejected or no longer pending.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Post is already approved" },
            },
          },
        },
      },
    },
  },

  "/group/{groupId}/request-join": {
    post: {
      tags: ["Groups"],
      operationId: "requestJoinGroup",
      summary: "Join an open group or request to join a closed group",
      description:
        "Requires `BearerAuth`. If `group.isOpen === true`, adds caller immediately as `member` (no join request or notification); if `group.isOpen === false`, creates a `pending` `GroupJoinRequest` and emits `GROUP_JOIN_REQUEST` to owners/admins. Both paths return `200` with `\"Group join request sent successfully\"`. Rejects active members, duplicate pending requests, and previously rejected (banned) users with `400`.",
      parameters: [{ $ref: "#/components/parameters/GroupIdPathParam" }],
      responses: {
        "200": {
          description: "Joined open group or join request submitted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: {
                success: true,
                message: "Group join request sent successfully",
              },
            },
          },
        },
        "400": {
          description: "Invalid group ID, already a member, duplicate request, or previously rejected.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: {
                status: "fail",
                message: "You are already a member of this group",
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

  "/group/{groupId}/check-user-joined-to-group": {
    get: {
      tags: ["Groups"],
      operationId: "checkUserJoinedGroup",
      summary: "Check whether the authenticated user is an active member of a group",
      description:
        "Requires `BearerAuth`. Verifies the group exists (`404` otherwise) and returns `{ isJoined: boolean }` based on active membership (`leavedAt: null`).",
      parameters: [{ $ref: "#/components/parameters/GroupIdPathParam" }],
      responses: {
        "200": {
          description: "Membership check result.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "object",
                    required: ["isJoined"],
                    properties: {
                      isJoined: { type: "boolean", example: true },
                    },
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Invalid group ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid group ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },

  "/group/{groupId}/cancel-request": {
    delete: {
      tags: ["Groups"],
      operationId: "cancelGroupJoinRequest",
      summary: "Cancel caller's pending join request for a group",
      description:
        "Requires `BearerAuth`. Deletes the caller's own `GroupJoinRequest` for `:groupId` with `status: \"pending\"`.",
      parameters: [{ $ref: "#/components/parameters/GroupIdPathParam" }],
      responses: {
        "200": {
          description: "Pending join request cancelled.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              example: { success: true, message: "Group join request cancelled" },
            },
          },
        },
        "400": {
          description: "Invalid group ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "A valid group ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Group not found or no pending join request found.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "No pending join request found for this group",
              },
            },
          },
        },
      },
    },
  },

  "/group/{groupId}/list-requests-join": {
    get: {
      tags: ["Groups"],
      operationId: "listGroupJoinRequests",
      summary: "List all join requests for a group",
      description:
        "Requires `BearerAuth`. Restricted to active `owner` or `admin` members (note: non-members and regular `member` users receive `400`, not `403`). Returns all requests (`pending`, `accepted`, `rejected`) ordered by `createdAt desc`. Note: controller currently lacks a `return` statement on the empty-array branch.",
      parameters: [{ $ref: "#/components/parameters/GroupIdPathParam" }],
      responses: {
        "200": {
          description: "List of group join requests.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/GroupJoinRequestItem" },
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Invalid group ID, caller is not a member, or caller is not an admin/owner.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: { status: "fail", message: "You are not an admin of this group" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },

  "/group/{groupId}/requests-join/{requestId}": {
    patch: {
      tags: ["Groups"],
      operationId: "updateGroupJoinRequestStatus",
      summary: "Accept or reject a group join request",
      description:
        "Requires `BearerAuth`. Restricted to active `owner` or `admin` of `request.groupId` (non-members receive `400`; regular `member` receives `403`). Accepting runs a transaction that updates request status, adds requester as `member`, and emits `GROUP_JOIN_ACCEPTED`. Note: `:groupId` path param is validated as numeric but not cross-checked against `request.groupId` in service.",
      parameters: [
        { $ref: "#/components/parameters/GroupIdPathParam" },
        { $ref: "#/components/parameters/GroupJoinRequestIdPathParam" },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateGroupJoinRequestStatusRequest" },
            example: { status: "accepted" },
          },
        },
      },
      responses: {
        "200": {
          description: "Join request accepted or rejected.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SimpleSuccessMessageResponse" },
              examples: {
                accepted: {
                  summary: "Accepted",
                  value: {
                    success: true,
                    message: "Group join request accepted successfully",
                  },
                },
                rejected: {
                  summary: "Rejected",
                  value: {
                    success: true,
                    message: "Group join request rejected successfully",
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Invalid IDs, caller not a member, or request already in target/accepted status.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              example: {
                status: "fail",
                message: "this user is already a member of this group",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": {
          description: "Caller is blocked or lacks owner/admin permission.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "You do not have permission to perform this action",
              },
            },
          },
        },
        "404": {
          description: "Join request not found.",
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
};
