import type { OpenAPIV3 } from "openapi-types";
import { parameters } from "./components/parameters";
import { responses } from "./components/responses";
import { schemas } from "./components/schemas";
import { securitySchemes } from "./components/security-schemes";
import { authPaths } from "./paths/auth.paths";
import { friendPaths } from "./paths/friend.paths";
import { groupPaths } from "./paths/group.paths";
import { notificationPaths } from "./paths/notification.paths";
import { postPaths } from "./paths/post.paths";
import { userPaths } from "./paths/user.paths";

export const buildOpenApiSpec = (configuredServerUrl?: string): OpenAPIV3.Document => {
  const normalizedServerUrl = configuredServerUrl?.trim().replace(/\/+$/, "");
  const servers: OpenAPIV3.ServerObject[] = [
    {
      url: "/",
      description: "Current server (relative origin — works locally and in deployed environments)",
    },
  ];

  if (normalizedServerUrl && normalizedServerUrl !== "/") {
    servers.push({
      url: normalizedServerUrl,
      description: "Configured environment server URL",
    });
  }

  return {
    openapi: "3.0.3",
    info: {
      title: "Facebook Clone Backend API",
      version: "1.0.0",
      description: [
        "Comprehensive OpenAPI 3.0.3 specification synchronized with the Express 5 + TypeScript + Prisma 7 + PostgreSQL backend.",
        "",
        "## Authentication",
        "- **Bearer JWT (`BearerAuth`)**: Most endpoints require `Authorization: Bearer <accessToken>`, enforced by `authenticate` (`src/middlewares/authentication.ts`). Missing/invalid/expired tokens or soft-deleted users (`deletedAt !== null`) return `401`; blocked users (`isBlocked === true`) return `403`.",
        "- **Refresh Token Cookie (`RefreshTokenCookie`)**: `POST /auth/register` and `POST /auth/login` issue an `HttpOnly`, `SameSite` (`COOKIE_SAME_SITE`, default `strict`) cookie named `refreshToken`. `POST /auth/refresh-token` rotates the session atomically with reuse detection (revoking all active sessions on reuse).",
        "",
        "## Authorization & Access Control",
        "- **System Roles (`Role`)**: `src/middlewares/authorize.ts` defines `restrictTo(...roles)` for `admin` | `user`, though no registered route currently mounts `restrictTo`.",
        "- **Domain-Level RBAC**: Access control is enforced in services and `canViewPost`: group `owner` > `admin` > `member` hierarchy, resource ownership (`userId === req.user.id`), `Profile.isPrivate` + accepted friendship checks, and group `isPrivate` / `isOpen` / `canAnyOneWritePost` rules.",
        "",
        "## Error Formats",
        "- **Global Error Handler (`AppError`)**: Production returns `{ status: \"fail\" | \"error\", message }`. Development (`MODE_ENV === \"dev\"`) adds `error` and `stack`.",
        "- **Inline Controller Validation**: Some controllers validate path/query params directly with `res.status(400).json({ success: false, message })`.",
        "",
        "## Pagination & Uploads",
        "- **Standard Cursor Pagination (`parseCursorPaginationQuery`)**: `limit` (`1..50`, default `10`) and positive integer `cursor`, returning `nextCursor` and `hasMore` (or `nextCursor` only on `/post/feed`, `/post/user/:username`, and `/group/:groupId/posts/list`).",
        "- **Legacy Inline Pagination**: `/friends/requests/received`, `/friends/requests/sent`, `/friends/list`, and `/group/:groupId/discover-members` parse `Number(req.query.limit)` / `Number(req.query.cursor)` directly without `1..50` bounds.",
        "- **File Uploads (`multer`)**: Stored in `backend/uploads/`. `/user/profile/me/avatar`, `/user/profile/me/cover`, and `PATCH /group/:groupId` validate MIME (`image/jpeg`, `image/png`, `image/webp`, `image/gif`) and `5MB` max size via `validateUploadedImageFile`; post and comment image uploads use Multer without MIME/size validation.",
      ].join("\n"),
    },
    servers,
    security: [{ BearerAuth: [] }],
    tags: [
      {
        name: "Auth",
        description: "Registration, login, session rotation, logout, email verification, and password recovery.",
      },
      {
        name: "Users & Accounts",
        description: "User search and self-service account name update or soft deletion.",
      },
      {
        name: "Profiles & Media",
        description: "User profile details, privacy settings, avatar, and cover image management.",
      },
      {
        name: "Friends",
        description: "Friend requests, acceptance/rejection/cancellation, unfriending, and friendship state.",
      },
      {
        name: "Groups",
        description: "Group creation, settings, membership discovery, role management, ownership transfer, and join requests.",
      },
      {
        name: "Group Posts",
        description: "Creating, listing, and moderating posts inside groups.",
      },
      {
        name: "Posts & Feed",
        description: "Home feed, user timelines, post creation, sharing, viewing, updating, and soft deletion.",
      },
      {
        name: "Saved Posts",
        description: "Bookmarking, unbookmarking, and listing saved posts.",
      },
      {
        name: "Comments & Replies",
        description: "Top-level post comments and nested comment replies with optional image attachments.",
      },
      {
        name: "Reactions",
        description: "Toggling, listing, and removing reactions (`love`, `haha`, `egg`, `wow`, `sad`, `angry`) on posts and comments.",
      },
      {
        name: "Notifications",
        description: "Listing, real-time SSE streaming, marking read, and deleting notifications.",
      },
      {
        name: "Notification Settings",
        description: "Managing and resetting per-category in-app notification preferences.",
      },
    ],
    components: {
      securitySchemes,
      parameters,
      responses,
      schemas,
    },
    paths: {
      ...authPaths,
      ...userPaths,
      ...friendPaths,
      ...groupPaths,
      ...postPaths,
      ...notificationPaths,
    },
  };
};

export const openApiSpec: OpenAPIV3.Document = buildOpenApiSpec();

export default openApiSpec;
