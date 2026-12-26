import type { OpenAPIV3 } from "openapi-types";

export const notificationPaths: OpenAPIV3.PathsObject = {
  "/notifications": {
    get: {
      tags: ["Notifications"],
      operationId: "listNotifications",
      summary: "List notifications for the authenticated user",
      description:
        "Requires `BearerAuth`. Keyset-paginated list ordered by `createdAt desc, id desc` (`limit` 1..50 default 10, `cursor` = `Notifications.id`). Optional `isRead` (`\"true\"` | `\"false\"`) filter. Always returns total `unreadCount` for the recipient regardless of `isRead` or `cursor`.",
      parameters: [
        { $ref: "#/components/parameters/NotificationIsReadQueryParam" },
        { $ref: "#/components/parameters/LimitQueryParam" },
        { $ref: "#/components/parameters/CursorQueryParam" },
      ],
      responses: {
        "200": {
          description: "Paginated notifications and total unread count.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ListNotificationsResponse" },
            },
          },
        },
        "400": {
          description: "Invalid `isRead`, invalid `limit`, or invalid/non-matching `cursor`.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BadRequestErrorBody" },
              examples: {
                invalidIsRead: {
                  summary: "Invalid isRead value",
                  value: { success: false, message: "isRead must be true or false" },
                },
                invalidCursor: {
                  summary: "Non-existent cursor",
                  value: { status: "fail", message: "Invalid cursor" },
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

  "/notifications/stream": {
    get: {
      tags: ["Notifications"],
      operationId: "streamNotifications",
      summary: "Open a real-time Server-Sent Events (SSE) notification stream",
      description:
        "Requires `BearerAuth` via `Authorization: Bearer <token>` header (cookies/query-string tokens are not accepted). Opens a persistent `text/event-stream` connection via `sseHub` (multiple simultaneous tabs/connections per user supported). Immediately emits `event: connected` with `{\"unreadCount\": <number>}`, sends `: keep-alive` heartbeat comments every 25 seconds, and pushes live `event: notification` frames serialized as `NotificationItem` JSON whenever `notifySafely` delivers an enabled notification.",
      responses: {
        "200": {
          description: "SSE stream established.",
          headers: {
            "Content-Type": {
              schema: { type: "string", enum: ["text/event-stream; charset=utf-8"] },
            },
            "Cache-Control": {
              schema: { type: "string", enum: ["no-cache, no-transform"] },
            },
            Connection: {
              schema: { type: "string", enum: ["keep-alive"] },
            },
            "X-Accel-Buffering": {
              schema: { type: "string", enum: ["no"] },
            },
          },
          content: {
            "text/event-stream": {
              schema: {
                type: "string",
                description:
                  "SSE frame stream: `event: connected\\ndata: {\"unreadCount\":3}\\n\\n`, `: keep-alive\\n\\n`, and `event: notification\\ndata: <NotificationItem JSON>\\n\\n`.",
              },
              example:
                "event: connected\ndata: {\"unreadCount\":3}\n\n: keep-alive\n\nevent: notification\ndata: {\"id\":42,\"actionType\":\"POST_COMMENT\",\"entityType\":\"POST\",\"entityId\":101,\"content\":\"commented on your post\",\"isRead\":false,\"createdAt\":\"2026-12-17T19:00:00.000Z\",\"recipientId\":7,\"actorId\":12,\"actor\":{\"id\":12,\"name\":\"Jane Smith\",\"username\":\"jane-smith-a1b2c3d4\",\"publicId\":\"a1b2c3d4\",\"image\":null}}\n\n",
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/notifications/read-all": {
    patch: {
      tags: ["Notifications"],
      operationId: "markAllNotificationsRead",
      summary: "Mark all unread notifications as read",
      description:
        "Requires `BearerAuth`. Marks all unread notifications (`isRead: false`) belonging to `req.user.id` as read and returns `updatedCount`.",
      responses: {
        "200": {
          description: "Unread notifications marked as read.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/MarkAllReadResponse" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/notifications/settings": {
    get: {
      tags: ["Notification Settings"],
      operationId: "getNotificationSettings",
      summary: "Get the authenticated user's notification preferences",
      description:
        "Requires `BearerAuth`. Lazily initializes and returns the user's `NotificationSettings` row (all 7 flags default to `true`).",
      responses: {
        "200": {
          description: "Current notification settings.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/NotificationSettingsResponse" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
    patch: {
      tags: ["Notification Settings"],
      operationId: "updateNotificationSettings",
      summary: "Update the authenticated user's notification preferences",
      description:
        "Requires `BearerAuth`. Validates `updateNotificationSettingsSchema` (`.strict()`, rejects unknown fields and empty objects; at least one boolean flag required). Upserts `NotificationSettings` for `req.user.id`.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateNotificationSettingsRequest" },
            example: {
              reacts: false,
              shares: true,
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Notification settings updated.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/NotificationSettingsResponse" },
              example: {
                success: true,
                message: "Notification settings updated successfully",
                data: {
                  settings: {
                    id: 3,
                    inAppEnabled: true,
                    comments: true,
                    reacts: false,
                    shares: true,
                    friendRequests: true,
                    groups: true,
                    securityAlerts: true,
                    createdAt: "2026-12-01T10:00:00.000Z",
                    updatedAt: "2026-12-17T19:00:00.000Z",
                    userId: 7,
                  },
                },
              },
            },
          },
        },
        "400": {
          description: "Empty body, unrecognized property, or non-boolean value.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: {
                status: "fail",
                message: "At least one notification setting must be provided",
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },

  "/notifications/settings/reset": {
    post: {
      tags: ["Notification Settings"],
      operationId: "resetNotificationSettings",
      summary: "Reset notification preferences to defaults",
      description:
        "Requires `BearerAuth`. Resets all 7 flags (`inAppEnabled`, `comments`, `reacts`, `shares`, `friendRequests`, `groups`, `securityAlerts`) to `true`.",
      responses: {
        "200": {
          description: "Notification settings reset to defaults.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/NotificationSettingsResponse" },
              example: {
                success: true,
                message: "Notification settings reset to defaults",
                data: {
                  settings: {
                    id: 3,
                    inAppEnabled: true,
                    comments: true,
                    reacts: true,
                    shares: true,
                    friendRequests: true,
                    groups: true,
                    securityAlerts: true,
                    createdAt: "2026-12-01T10:00:00.000Z",
                    updatedAt: "2026-12-17T19:00:00.000Z",
                    userId: 7,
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

  "/notifications/{notificationId}/read": {
    patch: {
      tags: ["Notifications"],
      operationId: "markNotificationRead",
      summary: "Mark a single notification as read",
      description:
        "Requires `BearerAuth`. Scoped to `recipientId === req.user.id`. Idempotent if already read. Note that `data` contains the `NotificationItem` object directly (not wrapped in `{ notification }`).",
      parameters: [{ $ref: "#/components/parameters/NotificationIdPathParam" }],
      responses: {
        "200": {
          description: "Notification marked as read.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["success", "message", "data"],
                properties: {
                  success: { type: "boolean", enum: [true], example: true },
                  message: { type: "string", example: "Notification marked as read" },
                  data: { $ref: "#/components/schemas/NotificationItem" },
                },
              },
            },
          },
        },
        "400": {
          description: "Invalid notification ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid notification ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Notification not found or owned by another user.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Notification not found" },
            },
          },
        },
      },
    },
  },

  "/notifications/{notificationId}": {
    delete: {
      tags: ["Notifications"],
      operationId: "deleteNotification",
      summary: "Delete a single notification",
      description:
        "Requires `BearerAuth`. Deletes the notification only if `recipientId === req.user.id`.",
      parameters: [{ $ref: "#/components/parameters/NotificationIdPathParam" }],
      responses: {
        "200": {
          description: "Notification deleted.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DeleteNotificationResponse" },
            },
          },
        },
        "400": {
          description: "Invalid notification ID.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/InlineValidationErrorResponse" },
              example: { success: false, message: "A valid notification ID is required" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": {
          description: "Notification not found or owned by another user.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/AppErrorResponse" },
              example: { status: "fail", message: "Notification not found" },
            },
          },
        },
      },
    },
  },
};
