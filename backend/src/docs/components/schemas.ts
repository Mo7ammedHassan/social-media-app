import type { OpenAPIV3 } from "openapi-types";

const nullableRef = (ref: string, description?: string): OpenAPIV3.SchemaObject => ({
  allOf: [{ $ref: ref }],
  nullable: true,
  ...(description ? { description } : {}),
});

export const schemas: Record<string, OpenAPIV3.SchemaObject> = {
  // =========================================================
  // Enums
  // =========================================================
  Role: {
    type: "string",
    enum: ["admin", "user"],
    description: "System-level user role (`src/enums/role.enum.ts`).",
    example: "user",
  },
  FriendshipStatus: {
    type: "string",
    enum: ["pending", "accepted", "rejected"],
    description: "Friendship request status (`src/enums/friend-ship-status.ts`).",
    example: "accepted",
  },
  GroupRole: {
    type: "string",
    enum: ["owner", "admin", "member"],
    description: "Member role inside a group (`src/enums/group-role.ts`).",
    example: "member",
  },
  GroupJoinRequestStatus: {
    type: "string",
    enum: ["pending", "accepted", "rejected"],
    description: "Group join request status (`src/enums/group-status-requests.ts`).",
    example: "pending",
  },
  PostStatus: {
    type: "string",
    enum: ["approved", "pending", "rejected"],
    description: "Post moderation status (`src/enums/post-status.ts`).",
    example: "approved",
  },
  PostType: {
    type: "string",
    enum: ["normal", "shared"],
    description: "Post type (`PostType` in `src/Repositories/post.repository.ts`).",
    example: "normal",
  },
  ReactType: {
    type: "string",
    enum: ["love", "haha", "egg", "wow", "sad", "angry"],
    description: "Supported reaction types (`src/enums/react-type.ts`).",
    example: "love",
  },
  Gender: {
    type: "string",
    enum: ["male", "female"],
    description: "Allowed profile gender values (`updateProfileSchema`).",
    example: "male",
  },
  NotificationActionType: {
    type: "string",
    enum: [
      "ACCOUNT_WELCOME",
      "NEW_LOGIN",
      "PASSWORD_RESET_REQUESTED",
      "PASSWORD_CHANGED",
      "POST_COMMENT",
      "COMMENT_REPLY",
      "POST_REACT",
      "COMMENT_REACT",
      "POST_SHARED",
      "FRIEND_REQUEST_RECEIVED",
      "FRIEND_REQUEST_ACCEPTED",
      "GROUP_JOIN_REQUEST",
      "GROUP_JOIN_ACCEPTED",
      "GROUP_POST_PENDING",
      "GROUP_POST_APPROVED",
      "GROUP_POST_REJECTED",
      "GROUP_ROLE_UPDATED",
    ],
    description: "Notification action types (`src/enums/notification.enum.ts`).",
    example: "POST_COMMENT",
  },
  NotificationEntityType: {
    type: "string",
    enum: ["USER", "POST", "COMMENT", "GROUP"],
    description: "Notification target entity types (`src/enums/notification.enum.ts`).",
    example: "POST",
  },

  // =========================================================
  // Error & Generic Envelopes
  // =========================================================
  AppErrorResponse: {
    type: "object",
    required: ["status", "message"],
    properties: {
      status: {
        type: "string",
        enum: ["fail", "error"],
        description: "`\"fail\"` for 4xx client errors; `\"error\"` for 5xx server errors.",
        example: "fail",
      },
      message: {
        type: "string",
        example: "You are not logged in. Please log in to get access",
      },
      error: {
        type: "object",
        additionalProperties: true,
        description: "Included only when `MODE_ENV === \"dev\"`.",
      },
      stack: {
        type: "string",
        description: "Stack trace included only when `MODE_ENV === \"dev\"`.",
      },
    },
  },
  InlineValidationErrorResponse: {
    type: "object",
    required: ["success", "message"],
    properties: {
      success: {
        type: "boolean",
        enum: [false],
        example: false,
      },
      message: {
        type: "string",
        example: "A valid post ID is required",
      },
    },
  },
  BadRequestErrorBody: {
    oneOf: [
      { $ref: "#/components/schemas/AppErrorResponse" },
      { $ref: "#/components/schemas/InlineValidationErrorResponse" },
    ],
  },
  SimpleSuccessMessageResponse: {
    type: "object",
    required: ["success", "message"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Operation completed successfully" },
    },
  },

  // =========================================================
  // Shared Media & Author Projections
  // =========================================================
  ImageFilePath: {
    type: "object",
    required: ["filePath"],
    properties: {
      filePath: {
        type: "string",
        example: "uploads/avatar-1760000000000.jpg",
      },
    },
  },
  ImageSummary: {
    type: "object",
    required: ["id", "publicId", "fileName", "filePath"],
    properties: {
      id: { type: "integer", example: 10 },
      publicId: { type: "string", example: "a1b2c3d4e5f60718293a4b5c6d7e8f90" },
      fileName: { type: "string", example: "avatar.jpg" },
      filePath: { type: "string", example: "uploads/avatar-1760000000000.jpg" },
    },
  },
  ImageFull: {
    type: "object",
    required: [
      "id",
      "publicId",
      "fileName",
      "filePath",
      "orderIndex",
      "description",
      "createdAt",
    ],
    properties: {
      id: { type: "integer", example: 10 },
      publicId: { type: "string", example: "local-1760000000000-0-1a2b3c4d5e6f7a8b" },
      fileName: { type: "string", example: "photo.jpg" },
      filePath: { type: "string", example: "uploads/photo-1760000000000.jpg" },
      orderIndex: { type: "integer", example: 0 },
      description: { type: "string", nullable: true, example: null },
      createdAt: { type: "string", format: "date-time" },
    },
  },
  PublicAuthor: {
    type: "object",
    required: ["id", "name", "username", "publicId", "image"],
    properties: {
      id: { type: "integer", example: 7 },
      name: { type: "string", example: "John Doe" },
      username: { type: "string", nullable: true, example: "john-doe-9f8e7d6c5b4a3210" },
      publicId: { type: "string", nullable: true, example: "9f8e7d6c5b4a32109f8e7d6c5b4a3210" },
      image: nullableRef("#/components/schemas/ImageFilePath"),
    },
  },
  MediaRemoveResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Avatar removed successfully" },
      data: {
        type: "object",
        required: ["removed"],
        properties: {
          removed: { type: "boolean", example: true },
        },
      },
    },
  },
  ImageUploadResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Avatar updated successfully" },
      data: {
        type: "object",
        required: ["image"],
        properties: {
          image: { $ref: "#/components/schemas/ImageSummary" },
        },
      },
    },
  },

  // =========================================================
  // Auth Module Schemas
  // =========================================================
  RegisterRequest: {
    type: "object",
    required: ["name", "email", "password", "confirmPassword"],
    description:
      "At least one of `dateOfBirth` or `dbo` must be supplied in `YYYY-MM-DD` format (user must be at least 10 years old).",
    properties: {
      name: {
        type: "string",
        minLength: 1,
        maxLength: 100,
        example: "John Doe",
      },
      email: {
        type: "string",
        format: "email",
        description: "Trimmed and lowercased before validation/lookup.",
        example: "john.doe@example.com",
      },
      password: {
        type: "string",
        minLength: 8,
        description:
          "At least 8 characters with at least one letter, one number, and one special character (`!@#$%^&*(),.?\":{}|<>`).",
        example: "StrongPass1!",
      },
      confirmPassword: {
        type: "string",
        minLength: 8,
        description: "Must match `password`.",
        example: "StrongPass1!",
      },
      dateOfBirth: {
        type: "string",
        format: "date",
        description: "Date of birth in `YYYY-MM-DD` format (valid calendar date, age >= 10). Required unless `dbo` is provided.",
        example: "2000-05-15",
      },
      dbo: {
        type: "string",
        format: "date",
        description: "Alias for `dateOfBirth` with identical validation rules.",
        example: "2000-05-15",
      },
    },
  },
  LoginRequest: {
    type: "object",
    required: ["email", "password"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "john.doe@example.com",
      },
      password: {
        type: "string",
        minLength: 1,
        example: "StrongPass1!",
      },
    },
  },
  ForgotPasswordRequest: {
    type: "object",
    required: ["email"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "john.doe@example.com",
      },
    },
  },
  ResetPasswordRequest: {
    type: "object",
    required: ["email", "code", "newPassword", "confirmNewPassword"],
    properties: {
      email: {
        type: "string",
        format: "email",
        example: "john.doe@example.com",
      },
      code: {
        type: "string",
        pattern: "^\\d{6}$",
        description: "6-digit numeric OTP sent to the user's email (15-minute TTL).",
        example: "482910",
      },
      newPassword: {
        type: "string",
        minLength: 8,
        description:
          "At least 8 characters with at least one letter, one number, and one special character.",
        example: "NewStrongPass2@",
      },
      confirmNewPassword: {
        type: "string",
        minLength: 8,
        description: "Must match `newPassword`.",
        example: "NewStrongPass2@",
      },
    },
  },
  VerifyEmailRequest: {
    type: "object",
    required: ["code"],
    properties: {
      code: {
        type: "string",
        pattern: "^\\d{6}$",
        description: "6-digit numeric OTP sent via `POST /auth/send-verification-email`.",
        example: "193847",
      },
    },
  },
  ChangePasswordRequest: {
    type: "object",
    required: ["currentPassword", "newPassword", "confirmNewPassword"],
    properties: {
      currentPassword: {
        type: "string",
        minLength: 1,
        example: "StrongPass1!",
      },
      newPassword: {
        type: "string",
        minLength: 8,
        description:
          "Must differ from `currentPassword` and contain at least 8 chars, one letter, one number, and one special character.",
        example: "NewStrongPass2@",
      },
      confirmNewPassword: {
        type: "string",
        minLength: 8,
        description: "Must match `newPassword`.",
        example: "NewStrongPass2@",
      },
    },
  },
  AuthUserBasic: {
    type: "object",
    required: ["id", "name", "email"],
    properties: {
      id: { type: "integer", example: 7 },
      name: { type: "string", example: "John Doe" },
      email: { type: "string", format: "email", example: "john.doe@example.com" },
    },
  },
  AuthTokenResponse: {
    type: "object",
    required: ["status", "token", "data"],
    properties: {
      status: { type: "string", enum: ["success"], example: "success" },
      token: {
        type: "string",
        description: "Signed JWT access token.",
        example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      },
      data: {
        type: "object",
        required: ["user"],
        properties: {
          user: { $ref: "#/components/schemas/AuthUserBasic" },
        },
      },
    },
  },
  RefreshTokenResponse: {
    type: "object",
    required: ["status", "token"],
    properties: {
      status: { type: "string", enum: ["success"], example: "success" },
      token: {
        type: "string",
        description: "Newly issued JWT access token.",
        example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      },
    },
  },
  AuthMessageResponse: {
    type: "object",
    required: ["status", "message"],
    properties: {
      status: { type: "string", enum: ["success"], example: "success" },
      message: { type: "string", example: "Email verified successfully." },
    },
  },
  AccountSummaryUser: {
    type: "object",
    required: [
      "id",
      "publicId",
      "username",
      "name",
      "email",
      "role",
      "isEmailVerified",
      "createdAt",
      "updatedAt",
      "image",
    ],
    properties: {
      id: { type: "integer", example: 7 },
      publicId: { type: "string", nullable: true, example: "9f8e7d6c5b4a32109f8e7d6c5b4a3210" },
      username: { type: "string", nullable: true, example: "john-doe-9f8e7d6c5b4a3210" },
      name: { type: "string", example: "John Doe" },
      email: { type: "string", format: "email", example: "john.doe@example.com" },
      role: { $ref: "#/components/schemas/Role" },
      isEmailVerified: { type: "boolean", example: true },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
      image: nullableRef("#/components/schemas/ImageFilePath"),
    },
  },
  AuthMeResponse: {
    type: "object",
    required: ["status", "data"],
    properties: {
      status: { type: "string", enum: ["success"], example: "success" },
      data: {
        type: "object",
        required: ["user"],
        properties: {
          user: { $ref: "#/components/schemas/AccountSummaryUser" },
        },
      },
    },
  },

  // =========================================================
  // User & Profile Module Schemas
  // =========================================================
  UserSearchItem: {
    type: "object",
    required: [
      "id",
      "publicId",
      "username",
      "name",
      "image",
      "isPrivate",
      "friendshipStatus",
    ],
    properties: {
      id: { type: "integer", example: 12 },
      publicId: { type: "string", nullable: true, example: "a1b2c3d4e5f60718293a4b5c6d7e8f90" },
      username: { type: "string", nullable: true, example: "jane-smith-a1b2c3d4" },
      name: { type: "string", example: "Jane Smith" },
      image: nullableRef("#/components/schemas/ImageFilePath"),
      isPrivate: { type: "boolean", example: false },
      friendshipStatus: nullableRef(
        "#/components/schemas/FriendshipStatus",
        "Relationship status between the caller and this user, or `null` if none exists.",
      ),
    },
  },
  UserSearchResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      data: {
        type: "object",
        required: ["users", "nextCursor", "hasMore"],
        properties: {
          users: {
            type: "array",
            items: { $ref: "#/components/schemas/UserSearchItem" },
          },
          nextCursor: { type: "integer", nullable: true, example: 12 },
          hasMore: { type: "boolean", example: false },
        },
      },
    },
  },
  UpdateAccountRequest: {
    type: "object",
    required: ["name"],
    properties: {
      name: {
        type: "string",
        minLength: 1,
        maxLength: 100,
        example: "Johnathan Doe",
      },
    },
  },
  UpdateAccountResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Account updated successfully" },
      data: {
        type: "object",
        required: ["user"],
        properties: {
          user: { $ref: "#/components/schemas/AccountSummaryUser" },
        },
      },
    },
  },
  DeleteAccountRequest: {
    type: "object",
    required: ["password"],
    properties: {
      password: {
        type: "string",
        minLength: 1,
        description: "Current password confirmation (trimmed before `bcrypt.compare`).",
        example: "StrongPass1!",
      },
    },
  },
  ProfileScalar: {
    type: "object",
    required: [
      "id",
      "isPrivate",
      "bio",
      "gender",
      "dateOfBirth",
      "city",
      "country",
      "school",
      "education",
      "work",
      "updatedAt",
      "coverId",
      "userId",
    ],
    properties: {
      id: { type: "integer", example: 7 },
      isPrivate: { type: "boolean", example: false },
      bio: { type: "string", nullable: true, example: "Software engineer" },
      gender: nullableRef("#/components/schemas/Gender"),
      dateOfBirth: { type: "string", format: "date-time" },
      city: { type: "string", nullable: true, example: "Cairo" },
      country: { type: "string", nullable: true, example: "Egypt" },
      school: { type: "string", nullable: true, example: "Cairo High School" },
      education: { type: "string", nullable: true, example: "Computer Science" },
      work: { type: "string", nullable: true, example: "Backend Engineer" },
      updatedAt: { type: "string", format: "date-time" },
      coverId: { type: "integer", nullable: true, example: 15 },
      userId: { type: "integer", example: 7 },
    },
  },
  MyProfile: {
    allOf: [
      { $ref: "#/components/schemas/ProfileScalar" },
      {
        type: "object",
        required: ["cover"],
        properties: {
          cover: nullableRef("#/components/schemas/ImageSummary"),
        },
      },
    ],
  },
  UpdateProfileRequest: {
    type: "object",
    description:
      "At least one defined field must be provided (`null` clears nullable fields). Empty `{}` is rejected with `400`.",
    properties: {
      bio: { type: "string", maxLength: 160, nullable: true, example: "Building things." },
      gender: nullableRef("#/components/schemas/Gender"),
      dateOfBirth: {
        type: "string",
        description: "`YYYY-MM-DD` or ISO-8601 date string; user must be at least 10 years old.",
        example: "1999-08-21",
      },
      city: { type: "string", maxLength: 100, nullable: true, example: "Alexandria" },
      country: { type: "string", maxLength: 100, nullable: true, example: "Egypt" },
      school: { type: "string", maxLength: 150, nullable: true, example: "STEM School" },
      education: { type: "string", maxLength: 150, nullable: true, example: "B.Sc. Computer Science" },
      work: { type: "string", maxLength: 150, nullable: true, example: "Tech Corp" },
      isPrivate: { type: "boolean", example: false },
    },
  },
  UpdateProfileResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Profile updated successfully" },
      data: { $ref: "#/components/schemas/ProfileScalar" },
    },
  },
  PrivateProfileResponseData: {
    type: "object",
    required: ["user", "isPrivate", "isOwner", "isFriend", "friendshipStatus"],
    description:
      "Redacted preview returned when `profile.isPrivate === true` and the caller is neither the owner nor an accepted friend. Note that `user.id` and all profile detail fields are omitted.",
    properties: {
      user: {
        type: "object",
        required: ["name", "username", "publicId", "image"],
        properties: {
          name: { type: "string", example: "Jane Smith" },
          username: { type: "string", nullable: true, example: "jane-smith-a1b2c3d4" },
          publicId: { type: "string", nullable: true, example: "a1b2c3d4e5f60718293a4b5c6d7e8f90" },
          image: nullableRef("#/components/schemas/ImageFilePath"),
        },
      },
      isPrivate: { type: "boolean", enum: [true], example: true },
      isOwner: { type: "boolean", enum: [false], example: false },
      isFriend: { type: "boolean", enum: [false], example: false },
      friendshipStatus: nullableRef("#/components/schemas/FriendshipStatus"),
    },
  },
  PublicProfileResponseData: {
    allOf: [
      { $ref: "#/components/schemas/ProfileScalar" },
      {
        type: "object",
        required: ["cover", "user", "isOwner", "isFriend", "friendshipStatus"],
        properties: {
          cover: nullableRef("#/components/schemas/ImageFilePath"),
          user: { $ref: "#/components/schemas/PublicAuthor" },
          isOwner: { type: "boolean", example: false },
          isFriend: { type: "boolean", example: true },
          friendshipStatus: nullableRef("#/components/schemas/FriendshipStatus"),
        },
      },
    ],
  },

  // =========================================================
  // Friends Module Schemas
  // =========================================================
  FriendUserSummary: {
    type: "object",
    required: ["id", "name", "avatar"],
    properties: {
      id: { type: "integer", example: 12 },
      name: { type: "string", example: "Jane Smith" },
      avatar: {
        type: "string",
        nullable: true,
        example: "uploads/avatar-1760000000000.jpg",
      },
    },
  },
  ReceivedFriendRequestItem: {
    type: "object",
    required: ["requestId", "createdAt", "sender"],
    properties: {
      requestId: { type: "integer", description: "`Friends.id` row identifier.", example: 25 },
      createdAt: { type: "string", format: "date-time" },
      sender: { $ref: "#/components/schemas/FriendUserSummary" },
    },
  },
  SentFriendRequestItem: {
    type: "object",
    required: ["requestId", "createdAt", "receiver"],
    properties: {
      requestId: { type: "integer", description: "`Friends.id` row identifier.", example: 26 },
      createdAt: { type: "string", format: "date-time" },
      receiver: { $ref: "#/components/schemas/FriendUserSummary" },
    },
  },
  FriendshipRecord: {
    type: "object",
    required: ["id", "status", "createdAt", "updatedAt", "userId", "friendId"],
    properties: {
      id: { type: "integer", example: 25 },
      status: { $ref: "#/components/schemas/FriendshipStatus" },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
      userId: { type: "integer", description: "Request sender's user ID.", example: 7 },
      friendId: { type: "integer", description: "Request receiver's user ID.", example: 12 },
    },
  },
  FriendshipStatusResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      data: {
        type: "object",
        required: ["friendshipStatus"],
        properties: {
          friendshipStatus: nullableRef("#/components/schemas/FriendshipRecord"),
        },
      },
    },
  },

  // =========================================================
  // Group Module Schemas
  // =========================================================
  GroupFull: {
    type: "object",
    required: [
      "id",
      "name",
      "description",
      "rules",
      "createdAt",
      "updatedAt",
      "canAnyOneWritePost",
      "isOpen",
      "isPrivate",
      "coverId",
    ],
    properties: {
      id: { type: "integer", example: 5 },
      name: { type: "string", example: "TypeScript Developers" },
      description: { type: "string", nullable: true, example: "A group for TypeScript engineers." },
      rules: { type: "string", nullable: true, example: "Be respectful. Stay on topic." },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
      canAnyOneWritePost: { type: "boolean", example: true },
      isOpen: { type: "boolean", example: true },
      isPrivate: { type: "boolean", example: false },
      coverId: { type: "integer", nullable: true, example: 22 },
    },
  },
  GroupMemberRecord: {
    type: "object",
    required: ["id", "role", "joinedAt", "groupId", "userId", "leavedAt"],
    properties: {
      id: { type: "integer", example: 1 },
      role: { $ref: "#/components/schemas/GroupRole" },
      joinedAt: { type: "string", format: "date-time" },
      groupId: { type: "integer", example: 5 },
      userId: { type: "integer", example: 7 },
      leavedAt: { type: "string", format: "date-time", nullable: true, example: null },
    },
  },
  MyGroupItem: {
    type: "object",
    required: [
      "membershipId",
      "role",
      "joinedAt",
      "id",
      "name",
      "description",
      "isOpen",
      "isPrivate",
      "canAnyOneWritePost",
      "createdAt",
      "cover",
      "_count",
    ],
    properties: {
      membershipId: { type: "integer", example: 14 },
      role: { $ref: "#/components/schemas/GroupRole" },
      joinedAt: { type: "string", format: "date-time" },
      id: { type: "integer", example: 5 },
      name: { type: "string", example: "TypeScript Developers" },
      description: { type: "string", nullable: true, example: "A group for TypeScript engineers." },
      isOpen: { type: "boolean", example: true },
      isPrivate: { type: "boolean", example: false },
      canAnyOneWritePost: { type: "boolean", example: true },
      createdAt: { type: "string", format: "date-time" },
      cover: nullableRef("#/components/schemas/ImageFilePath"),
      _count: {
        type: "object",
        required: ["members", "posts"],
        properties: {
          members: { type: "integer", example: 42 },
          posts: { type: "integer", example: 120 },
        },
      },
    },
  },
  GroupSearchItem: {
    type: "object",
    required: [
      "id",
      "name",
      "description",
      "isOpen",
      "isPrivate",
      "canAnyOneWritePost",
      "createdAt",
      "cover",
      "_count",
      "membershipRole",
      "joinRequestStatus",
    ],
    properties: {
      id: { type: "integer", example: 5 },
      name: { type: "string", example: "TypeScript Developers" },
      description: { type: "string", nullable: true, example: "A group for TypeScript engineers." },
      isOpen: { type: "boolean", example: true },
      isPrivate: { type: "boolean", example: false },
      canAnyOneWritePost: { type: "boolean", example: true },
      createdAt: { type: "string", format: "date-time" },
      cover: nullableRef("#/components/schemas/ImageFilePath"),
      _count: {
        type: "object",
        required: ["members"],
        properties: {
          members: { type: "integer", example: 42 },
        },
      },
      membershipRole: nullableRef("#/components/schemas/GroupRole"),
      joinRequestStatus: nullableRef("#/components/schemas/GroupJoinRequestStatus"),
    },
  },
  GroupCreatedData: {
    allOf: [
      { $ref: "#/components/schemas/GroupFull" },
      {
        type: "object",
        required: ["members", "cover"],
        properties: {
          members: {
            type: "array",
            items: { $ref: "#/components/schemas/GroupMemberRecord" },
          },
          cover: nullableRef("#/components/schemas/ImageFull"),
        },
      },
    ],
  },
  GroupUpdatedData: {
    allOf: [
      { $ref: "#/components/schemas/GroupFull" },
      {
        type: "object",
        required: ["cover"],
        properties: {
          cover: nullableRef("#/components/schemas/ImageSummary"),
        },
      },
    ],
  },
  GroupModeratorSummary: {
    type: "object",
    required: ["id", "name", "image"],
    properties: {
      id: { type: "integer", example: 7 },
      name: { type: "string", example: "John Doe" },
      image: nullableRef("#/components/schemas/ImageFilePath"),
    },
  },
  GroupDetailsResponse: {
    type: "object",
    required: [
      "id",
      "name",
      "description",
      "cover",
      "createdAt",
      "privacy",
      "canAnyOneJoin",
      "canAnyOneWritePost",
      "rules",
      "countMembers",
      "countPosts",
      "admins",
    ],
    properties: {
      id: { type: "integer", example: 5 },
      name: { type: "string", example: "TypeScript Developers" },
      description: { type: "string", nullable: true, example: "A group for TypeScript engineers." },
      cover: {
        type: "object",
        nullable: true,
        required: ["publicId", "fileName", "filePath"],
        properties: {
          publicId: { type: "string" },
          fileName: { type: "string" },
          filePath: { type: "string" },
        },
      },
      createdAt: {
        type: "string",
        description: "Formatted via `Date.prototype.toLocaleDateString(\"en-UK\")`.",
        example: "17/12/2026",
      },
      privacy: { type: "boolean", description: "Maps to `group.isPrivate`.", example: false },
      canAnyOneJoin: { type: "boolean", description: "Maps to `group.isOpen`.", example: true },
      canAnyOneWritePost: { type: "boolean", example: true },
      rules: { type: "string", nullable: true, example: "Be respectful." },
      countMembers: { type: "integer", example: 42 },
      countPosts: { type: "integer", example: 120 },
      owner: { $ref: "#/components/schemas/GroupModeratorSummary" },
      admins: {
        type: "array",
        items: { $ref: "#/components/schemas/GroupModeratorSummary" },
      },
    },
  },
  GroupDiscoverMemberItem: {
    type: "object",
    required: ["memberShipId", "userId", "name", "joinedAt", "role"],
    properties: {
      memberShipId: {
        type: "integer",
        description: "Note exact camelCase spelling `memberShipId` (`MembersOfGroup.id`).",
        example: 14,
      },
      userId: { type: "integer", example: 7 },
      name: { type: "string", example: "John Doe" },
      avatar: {
        type: "string",
        description: "Omitted when the user has no profile image (`member.user.image?.filePath`).",
        example: "uploads/avatar-1760000000000.jpg",
      },
      joinedAt: {
        type: "string",
        description: "Relative time string from `formatRelativeTimeEnglish`.",
        example: "5 minutes ago",
      },
      role: { $ref: "#/components/schemas/GroupRole" },
    },
  },
  GroupDiscoverMembersResponse: {
    type: "object",
    required: ["result", "cursor"],
    properties: {
      result: {
        type: "array",
        items: { $ref: "#/components/schemas/GroupDiscoverMemberItem" },
      },
      cursor: {
        type: "integer",
        nullable: true,
        description: "Last `memberShipId` when `result.length === limit`, otherwise `null`.",
        example: 14,
      },
    },
  },
  UpdateGroupRoleRequest: {
    type: "object",
    required: ["role"],
    properties: {
      role: {
        type: "string",
        enum: ["admin", "member"],
        description: "Target group role (`\"owner\"` is rejected; use transfer-ownership instead).",
        example: "admin",
      },
    },
  },
  UpdateGroupJoinRequestStatusRequest: {
    type: "object",
    required: ["status"],
    properties: {
      status: {
        type: "string",
        enum: ["accepted", "rejected"],
        example: "accepted",
      },
    },
  },
  GroupJoinRequestItem: {
    type: "object",
    required: [
      "requestId",
      "requesterId",
      "requesterName",
      "status",
      "createdAt",
      "avatar",
      "actedAt",
    ],
    properties: {
      requestId: { type: "integer", example: 24 },
      requesterId: { type: "integer", example: 18 },
      requesterName: { type: "string", example: "Ali Hassan" },
      status: { $ref: "#/components/schemas/GroupJoinRequestStatus" },
      createdAt: { type: "string", format: "date-time" },
      avatar: { type: "string", nullable: true, example: "uploads/avatar-1760000000000.jpg" },
      actorId: { type: "integer", nullable: true, example: 7 },
      actorName: { type: "string", nullable: true, example: "John Doe" },
      actedAt: { type: "string", format: "date-time", nullable: true },
    },
  },
  UpdateGroupPostStatusRequest: {
    type: "object",
    required: ["status"],
    additionalProperties: false,
    properties: {
      status: {
        type: "string",
        enum: ["approved", "rejected"],
        example: "approved",
      },
    },
  },
  GroupPostReviewData: {
    type: "object",
    required: [
      "id",
      "groupId",
      "userId",
      "status",
      "approvedById",
      "approvedAt",
      "updatedAt",
    ],
    properties: {
      id: { type: "integer", example: 101 },
      groupId: { type: "integer", nullable: true, example: 5 },
      userId: { type: "integer", example: 18 },
      status: { $ref: "#/components/schemas/PostStatus" },
      approvedById: { type: "integer", nullable: true, example: 7 },
      approvedAt: { type: "string", format: "date-time", nullable: true },
      updatedAt: { type: "string", format: "date-time" },
    },
  },

  // =========================================================
  // Posts, Saved Posts, Comments & Reactions Schemas
  // =========================================================
  PostScalar: {
    type: "object",
    required: [
      "id",
      "content",
      "loveCount",
      "hahaCount",
      "eggCount",
      "wowCount",
      "sadCount",
      "angryCount",
      "commentCount",
      "shareCount",
      "createdAt",
      "updatedAt",
      "isPrivate",
      "deletedAt",
      "type",
      "userId",
      "groupId",
      "status",
      "approvedById",
      "approvedAt",
      "parentPostId",
      "sharedFromPostId",
      "commentOnPost",
    ],
    properties: {
      id: { type: "integer", example: 101 },
      content: { type: "string", nullable: true, example: "Hello Facebook clone!" },
      loveCount: { type: "integer", example: 4 },
      hahaCount: { type: "integer", example: 1 },
      eggCount: { type: "integer", example: 0 },
      wowCount: { type: "integer", example: 2 },
      sadCount: { type: "integer", example: 0 },
      angryCount: { type: "integer", example: 0 },
      commentCount: { type: "integer", example: 3 },
      shareCount: { type: "integer", example: 1 },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
      isPrivate: { type: "boolean", example: false },
      deletedAt: { type: "string", format: "date-time", nullable: true, example: null },
      type: { $ref: "#/components/schemas/PostType" },
      userId: { type: "integer", example: 7 },
      groupId: { type: "integer", nullable: true, example: null },
      status: { $ref: "#/components/schemas/PostStatus" },
      approvedById: { type: "integer", nullable: true, example: null },
      approvedAt: { type: "string", format: "date-time", nullable: true, example: null },
      parentPostId: { type: "integer", nullable: true, example: null },
      sharedFromPostId: { type: "integer", nullable: true, example: null },
      commentOnPost: { type: "string", nullable: true, example: null },
    },
  },
  PostImageWithImage: {
    type: "object",
    required: ["id", "postId", "imageId", "image"],
    properties: {
      id: { type: "integer", example: 55 },
      postId: { type: "integer", example: 101 },
      imageId: { type: "integer", example: 10 },
      image: { $ref: "#/components/schemas/ImageFull" },
    },
  },
  PostWithImages: {
    allOf: [
      { $ref: "#/components/schemas/PostScalar" },
      {
        type: "object",
        required: ["images"],
        properties: {
          images: {
            type: "array",
            items: { $ref: "#/components/schemas/PostImageWithImage" },
          },
        },
      },
    ],
  },
  SharedFromPost: {
    type: "object",
    required: ["id", "userId", "commentOnPost", "createdAt", "deletedAt", "author", "group"],
    properties: {
      id: { type: "integer", example: 105 },
      userId: { type: "integer", example: 9 },
      commentOnPost: { type: "string", nullable: true, example: "Check this out!" },
      createdAt: { type: "string", format: "date-time" },
      deletedAt: { type: "string", format: "date-time", nullable: true, example: null },
      author: { $ref: "#/components/schemas/PublicAuthor" },
      group: {
        type: "object",
        nullable: true,
        required: ["id", "name", "isPrivate"],
        properties: {
          id: { type: "integer", example: 5 },
          name: { type: "string", example: "TypeScript Developers" },
          isPrivate: { type: "boolean", example: false },
        },
      },
    },
  },
  ParentPostWithRelations: {
    allOf: [
      { $ref: "#/components/schemas/PostScalar" },
      {
        type: "object",
        required: ["author", "images", "group"],
        properties: {
          author: { $ref: "#/components/schemas/PublicAuthor" },
          images: {
            type: "array",
            items: { $ref: "#/components/schemas/PostImageWithImage" },
          },
          group: nullableRef("#/components/schemas/GroupFull"),
        },
      },
    ],
  },
  FullPostWithRelations: {
    allOf: [
      { $ref: "#/components/schemas/PostScalar" },
      {
        type: "object",
        required: ["author", "images", "group", "sharedFromPost", "parentPost"],
        properties: {
          author: { $ref: "#/components/schemas/PublicAuthor" },
          images: {
            type: "array",
            items: { $ref: "#/components/schemas/PostImageWithImage" },
          },
          group: nullableRef("#/components/schemas/GroupFull"),
          sharedFromPost: nullableRef("#/components/schemas/SharedFromPost"),
          parentPost: nullableRef("#/components/schemas/ParentPostWithRelations"),
        },
      },
    ],
  },
  CreateTextPostRequest: {
    type: "object",
    required: ["content"],
    properties: {
      content: {
        type: "string",
        minLength: 1,
        description: "Required non-empty trimmed text content.",
        example: "Enjoying TypeScript and Express 5!",
      },
      isPrivate: {
        type: "boolean",
        default: false,
        description: "Accepts boolean or case-insensitive `\"true\"`/`\"false\"` string.",
        example: false,
      },
    },
  },
  SharePostRequest: {
    type: "object",
    additionalProperties: false,
    properties: {
      groupId: {
        type: "integer",
        minimum: 1,
        nullable: true,
        description: "Optional destination group ID. Omit or `null` to share on personal timeline.",
        example: null,
      },
      commentOnPost: {
        type: "string",
        maxLength: 5000,
        nullable: true,
        description: "Optional commentary added to the shared post.",
        example: "Great breakdown!",
      },
    },
  },
  SavedPostAvailableItem: {
    type: "object",
    required: ["savedId", "savedAt", "postId", "isUnavailable", "post"],
    properties: {
      savedId: { type: "integer", example: 33 },
      savedAt: { type: "string", format: "date-time" },
      postId: { type: "integer", example: 101 },
      isUnavailable: { type: "boolean", enum: [false], example: false },
      post: { $ref: "#/components/schemas/FullPostWithRelations" },
    },
  },
  SavedPostUnavailableItem: {
    type: "object",
    required: ["savedId", "savedAt", "postId", "isUnavailable", "message", "post"],
    properties: {
      savedId: { type: "integer", example: 34 },
      savedAt: { type: "string", format: "date-time" },
      postId: { type: "integer", example: 99 },
      isUnavailable: { type: "boolean", enum: [true], example: true },
      message: {
        type: "string",
        enum: ["This post has been deleted", "The original post has been deleted"],
        example: "This post has been deleted",
      },
      post: {
        type: "object",
        nullable: true,
        example: null,
      },
    },
  },
  SavedPostItem: {
    oneOf: [
      { $ref: "#/components/schemas/SavedPostAvailableItem" },
      { $ref: "#/components/schemas/SavedPostUnavailableItem" },
    ],
  },
  SavePostResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Post saved successfully" },
      data: {
        type: "object",
        required: ["savedId", "postId", "savedAt"],
        properties: {
          savedId: { type: "integer", example: 33 },
          postId: { type: "integer", example: 101 },
          savedAt: { type: "string", format: "date-time" },
        },
      },
    },
  },
  CommentWithRelations: {
    type: "object",
    required: [
      "id",
      "content",
      "loveCount",
      "hahaCount",
      "eggCount",
      "wowCount",
      "sadCount",
      "angryCount",
      "replyCount",
      "createdAt",
      "updatedAt",
      "postId",
      "userId",
      "imageId",
      "parentCommentId",
      "user",
      "image",
    ],
    properties: {
      id: { type: "integer", example: 305 },
      content: { type: "string", example: "Nice post!" },
      loveCount: { type: "integer", example: 2 },
      hahaCount: { type: "integer", example: 0 },
      eggCount: { type: "integer", example: 0 },
      wowCount: { type: "integer", example: 0 },
      sadCount: { type: "integer", example: 0 },
      angryCount: { type: "integer", example: 0 },
      replyCount: { type: "integer", example: 1 },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
      postId: { type: "integer", example: 101 },
      userId: { type: "integer", example: 7 },
      imageId: { type: "integer", nullable: true, example: null },
      parentCommentId: { type: "integer", nullable: true, example: null },
      user: { $ref: "#/components/schemas/PublicAuthor" },
      image: nullableRef("#/components/schemas/ImageSummary"),
    },
  },
  DeleteCommentResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Comment deleted successfully" },
      data: {
        type: "object",
        required: ["commentId", "deletedCount"],
        properties: {
          commentId: { type: "integer", example: 305 },
          deletedCount: {
            type: "integer",
            description: "Total deleted rows including the comment and all descendant replies.",
            example: 3,
          },
        },
      },
    },
  },
  ReactScalar: {
    type: "object",
    required: ["id", "reactType", "postId", "commentId", "userId"],
    properties: {
      id: { type: "integer", example: 88 },
      reactType: { $ref: "#/components/schemas/ReactType" },
      postId: { type: "integer", nullable: true, example: 101 },
      commentId: { type: "integer", nullable: true, example: null },
      userId: { type: "integer", example: 7 },
    },
  },
  ReactWithUser: {
    allOf: [
      { $ref: "#/components/schemas/ReactScalar" },
      {
        type: "object",
        required: ["user"],
        properties: {
          user: { $ref: "#/components/schemas/PublicAuthor" },
        },
      },
    ],
  },
  ReactCounts: {
    type: "object",
    required: [
      "loveCount",
      "hahaCount",
      "eggCount",
      "wowCount",
      "sadCount",
      "angryCount",
    ],
    properties: {
      loveCount: { type: "integer", example: 5 },
      hahaCount: { type: "integer", example: 2 },
      eggCount: { type: "integer", example: 0 },
      wowCount: { type: "integer", example: 1 },
      sadCount: { type: "integer", example: 0 },
      angryCount: { type: "integer", example: 0 },
    },
  },
  MyReaction: {
    type: "object",
    required: ["id", "reactType"],
    properties: {
      id: { type: "integer", example: 88 },
      reactType: { $ref: "#/components/schemas/ReactType" },
    },
  },
  ToggleReactRequest: {
    type: "object",
    required: ["reactType"],
    additionalProperties: false,
    properties: {
      reactType: { $ref: "#/components/schemas/ReactType" },
    },
  },
  ToggleReactResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Reaction added successfully" },
      data: {
        type: "object",
        required: ["action", "react", "counts"],
        properties: {
          action: {
            type: "string",
            enum: ["added", "updated", "removed"],
            example: "added",
          },
          react: nullableRef("#/components/schemas/ReactScalar"),
          counts: nullableRef("#/components/schemas/ReactCounts"),
        },
      },
    },
  },
  ListReactsResponse: {
    type: "object",
    required: ["success", "results", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      results: { type: "integer", example: 2 },
      data: {
        type: "object",
        required: ["reacts", "counts", "myReaction", "nextCursor", "hasMore"],
        properties: {
          reacts: {
            type: "array",
            items: { $ref: "#/components/schemas/ReactWithUser" },
          },
          counts: nullableRef("#/components/schemas/ReactCounts"),
          myReaction: nullableRef("#/components/schemas/MyReaction"),
          nextCursor: { type: "integer", nullable: true, example: null },
          hasMore: { type: "boolean", example: false },
        },
      },
    },
  },
  RemoveReactResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Reaction removed successfully" },
      data: {
        type: "object",
        required: ["removed", "counts"],
        properties: {
          removed: { type: "boolean", example: true },
          counts: nullableRef("#/components/schemas/ReactCounts"),
        },
      },
    },
  },

  // =========================================================
  // Notifications Module Schemas
  // =========================================================
  NotificationItem: {
    type: "object",
    required: [
      "id",
      "actionType",
      "entityType",
      "entityId",
      "content",
      "isRead",
      "createdAt",
      "recipientId",
      "actorId",
      "actor",
    ],
    properties: {
      id: { type: "integer", example: 42 },
      actionType: { $ref: "#/components/schemas/NotificationActionType" },
      entityType: { $ref: "#/components/schemas/NotificationEntityType" },
      entityId: { type: "integer", example: 101 },
      content: { type: "string", nullable: true, example: "commented on your post" },
      isRead: { type: "boolean", example: false },
      createdAt: { type: "string", format: "date-time" },
      recipientId: { type: "integer", example: 7 },
      actorId: { type: "integer", example: 12 },
      actor: { $ref: "#/components/schemas/PublicAuthor" },
    },
  },
  ListNotificationsResponse: {
    type: "object",
    required: ["success", "results", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      results: { type: "integer", example: 1 },
      data: {
        type: "object",
        required: ["notifications", "unreadCount", "nextCursor", "hasMore"],
        properties: {
          notifications: {
            type: "array",
            items: { $ref: "#/components/schemas/NotificationItem" },
          },
          unreadCount: { type: "integer", example: 3 },
          nextCursor: { type: "integer", nullable: true, example: null },
          hasMore: { type: "boolean", example: false },
        },
      },
    },
  },
  MarkAllReadResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "All notifications marked as read" },
      data: {
        type: "object",
        required: ["updatedCount"],
        properties: {
          updatedCount: { type: "integer", example: 5 },
        },
      },
    },
  },
  DeleteNotificationResponse: {
    type: "object",
    required: ["success", "message", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: { type: "string", example: "Notification deleted successfully" },
      data: {
        type: "object",
        required: ["notificationId"],
        properties: {
          notificationId: { type: "integer", example: 42 },
        },
      },
    },
  },
  NotificationSettings: {
    type: "object",
    required: [
      "id",
      "inAppEnabled",
      "comments",
      "reacts",
      "shares",
      "friendRequests",
      "groups",
      "securityAlerts",
      "createdAt",
      "updatedAt",
      "userId",
    ],
    properties: {
      id: { type: "integer", example: 3 },
      inAppEnabled: { type: "boolean", example: true },
      comments: { type: "boolean", example: true },
      reacts: { type: "boolean", example: true },
      shares: { type: "boolean", example: true },
      friendRequests: { type: "boolean", example: true },
      groups: { type: "boolean", example: true },
      securityAlerts: { type: "boolean", example: true },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
      userId: { type: "integer", example: 7 },
    },
  },
  UpdateNotificationSettingsRequest: {
    type: "object",
    additionalProperties: false,
    description:
      "At least one boolean setting must be supplied. Unknown keys are rejected by `.strict()`.",
    properties: {
      inAppEnabled: { type: "boolean", example: true },
      comments: { type: "boolean", example: true },
      reacts: { type: "boolean", example: false },
      shares: { type: "boolean", example: true },
      friendRequests: { type: "boolean", example: true },
      groups: { type: "boolean", example: true },
      securityAlerts: { type: "boolean", example: true },
    },
  },
  NotificationSettingsResponse: {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      message: {
        type: "string",
        description: "Included on `PATCH /notifications/settings` and `POST /notifications/settings/reset`.",
        example: "Notification settings updated successfully",
      },
      data: {
        type: "object",
        required: ["settings"],
        properties: {
          settings: { $ref: "#/components/schemas/NotificationSettings" },
        },
      },
    },
  },
};
