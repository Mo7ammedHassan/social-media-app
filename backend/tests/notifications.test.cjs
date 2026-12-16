require("ts-node").register({ files: true });

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { afterEach, test } = require("node:test");

const defaultNotificationMethods = {
  create: async (args) => ({
    id: 1,
    recipientId: args.data.recipientId,
    actorId: args.data.actorId,
    actionType: args.data.actionType,
    entityType: args.data.entityType,
    entityId: args.data.entityId,
    content: args.data.content ?? null,
    isRead: false,
    createdAt: new Date("2026-12-14T15:00:00.000Z"),
    actor: {
      id: args.data.actorId,
      name: `User ${args.data.actorId}`,
      username: `user-${args.data.actorId}`,
      publicId: `pub-${args.data.actorId}`,
      image: null,
    },
  }),
  findFirst: async () => null,
  findMany: async () => [],
  count: async () => 0,
  update: async (args) => ({
    id: args.where.id,
    recipientId: 1,
    actorId: 2,
    actionType: "POST_COMMENT",
    entityType: "POST",
    entityId: 10,
    content: args.data.content ?? "commented on your post",
    isRead: args.data.isRead ?? false,
    createdAt: new Date("2026-12-14T15:00:00.000Z"),
    actor: {
      id: 2,
      name: "User 2",
      username: "user-2",
      publicId: "pub-2",
      image: null,
    },
  }),
  updateMany: async () => ({ count: 0 }),
  deleteMany: async () => ({ count: 0 }),
};

const prisma = {
  notifications: { ...defaultNotificationMethods },
  membersOfGroup: { findFirst: async () => null, findMany: async () => [] },
  post: {
    findUnique: async () => ({ deletedAt: null, status: "approved" }),
    findMany: async () => [],
    updateMany: async () => ({ count: 1 }),
  },
  comment: {
    findUnique: async () => null,
    findFirst: async () => null,
    findMany: async () => [],
    create: async () => ({ id: 1 }),
    updateMany: async () => ({ count: 1 }),
  },
  react: {
    findUnique: async () => null,
    findFirst: async () => null,
    create: async (args) => ({ id: 1, ...args.data }),
    updateMany: async () => ({ count: 1 }),
    deleteMany: async () => ({ count: 1 }),
  },
  friends: {
    findFirst: async () => null,
    findMany: async () => [],
    create: async () => ({ id: 1 }),
    updateMany: async () => ({ count: 1 }),
  },
  group: { findUnique: async () => null },
  groupJoinRequest: { findUnique: async () => null },
  $transaction: async (callback) => callback(prisma),
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const {
  NotificationActionType,
  NotificationEntityType,
} = require("../src/enums/notification.enum");
const NotificationRepositoryModule = require("../src/Repositories/notification.repository");
const NotificationRepository = NotificationRepositoryModule.default;
const { notificationInclude } = NotificationRepositoryModule;
const GroupRepository = require("../src/Repositories/group.repository").default;
const PostRepositoryModule = require("../src/Repositories/post.repository");
const PostRepository = PostRepositoryModule.default;
const { PostStatus } = PostRepositoryModule;
const CommentRepository =
  require("../src/Repositories/comment.repository").default;
const ReactRepository =
  require("../src/Repositories/react.repository").default;
const FriendRepository =
  require("../src/Repositories/friends.repository").default;
const ReactType = require("../src/enums/react-type").default;
const GroupRole = require("../src/enums/group-role").default;
const GroupStatusRequest =
  require("../src/enums/group-status-requests").default;
const AppError = require("../src/utils/app-error").default;

const sseHub = require("../src/apis/notifications/sse-hub").default;
const {
  notifySafely,
  notifyGroupModeratorsSafely,
} = require("../src/apis/notifications/notify");

const listNotificationsService =
  require("../src/apis/notifications/list-notifications/service").default;
const listNotificationsController =
  require("../src/apis/notifications/list-notifications/controller").default;
const streamNotificationsController =
  require("../src/apis/notifications/stream/controller").default;
const markNotificationReadService =
  require("../src/apis/notifications/mark-read/service").default;
const markNotificationReadController =
  require("../src/apis/notifications/mark-read/controller").default;
const markAllNotificationsReadController =
  require("../src/apis/notifications/mark-all-read/controller").default;
const deleteNotificationService =
  require("../src/apis/notifications/delete-notification/service").default;
const deleteNotificationController =
  require("../src/apis/notifications/delete-notification/controller").default;
const notificationsRouter =
  require("../src/apis/notifications/router").default;

const createCommentService =
  require("../src/apis/posts/comments/create-comment/service").default;
const createReplyService =
  require("../src/apis/posts/comments/create-reply/service").default;
const toggleReactService =
  require("../src/apis/posts/reacts/toggle-react/service").default;
const toggleCommentReactService =
  require("../src/apis/posts/comments/reacts/toggle-react/service").default;
const sendRequestService =
  require("../src/apis/friend/send-request/service").default;
const updateGroupPostStatusService =
  require("../src/apis/group/posts/update-post-status/service").default;

const originalNotificationProto = {
  create: NotificationRepository.prototype.create,
  upsertDeduplicated: NotificationRepository.prototype.upsertDeduplicated,
  listByRecipient: NotificationRepository.prototype.listByRecipient,
  countUnread: NotificationRepository.prototype.countUnread,
  markAsRead: NotificationRepository.prototype.markAsRead,
  markAllAsRead: NotificationRepository.prototype.markAllAsRead,
  deleteById: NotificationRepository.prototype.deleteById,
};
const originalGroupProto = {
  getGroup: GroupRepository.prototype.getGroup,
  getMember: GroupRepository.prototype.getMember,
  getGroupModeratorIds: GroupRepository.prototype.getGroupModeratorIds,
};
const originalPostProto = {
  findPostAccessData: PostRepository.prototype.findPostAccessData,
  findGroupPostForReview: PostRepository.prototype.findGroupPostForReview,
  updatePendingGroupPostStatus:
    PostRepository.prototype.updatePendingGroupPostStatus,
};
const originalCommentProto = {
  findByIdWithImage: CommentRepository.prototype.findByIdWithImage,
  createCommentAndIncrementCount:
    CommentRepository.prototype.createCommentAndIncrementCount,
  createReplyAndIncrementCounts:
    CommentRepository.prototype.createReplyAndIncrementCounts,
};
const originalReactProto = {
  toggleReact: ReactRepository.prototype.toggleReact,
  toggleCommentReact: ReactRepository.prototype.toggleCommentReact,
};
const originalFriendProto = {
  getFriendshipStatus: FriendRepository.prototype.getFriendshipStatus,
  sendRequest: FriendRepository.prototype.sendRequest,
};

afterEach(() => {
  Object.assign(NotificationRepository.prototype, originalNotificationProto);
  Object.assign(GroupRepository.prototype, originalGroupProto);
  Object.assign(PostRepository.prototype, originalPostProto);
  Object.assign(CommentRepository.prototype, originalCommentProto);
  Object.assign(ReactRepository.prototype, originalReactProto);
  Object.assign(FriendRepository.prototype, originalFriendProto);
  prisma.notifications = { ...defaultNotificationMethods };
  sseHub.clear();
});

const runController = (controller, req) =>
  new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      jsonCalls: [],
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.jsonCalls.push(payload);
        resolve(this);
        return this;
      },
    };

    controller(req, res, (err) => {
      if (err) reject(err);
      else resolve(res);
    });
  });

const assertSafeActorSelect = (actorSelect) => {
  assert.ok(actorSelect && typeof actorSelect === "object");
  assert.equal(actorSelect.password, undefined);
  assert.equal(actorSelect.email, undefined);
  assert.equal(actorSelect.role, undefined);
  assert.equal(actorSelect.id, true);
  assert.equal(actorSelect.name, true);
  assert.equal(actorSelect.username, true);
  assert.equal(actorSelect.publicId, true);
};

// =========================================================================
// Router, Projection & Dispatcher
// =========================================================================

test("notificationInclude uses publicAuthorSelect and router orders static routes before /:notificationId", () => {
  assertSafeActorSelect(notificationInclude.actor.select);

  const routes = notificationsRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
    }));

  const listIdx = routes.findIndex(
    (r) => r.path === "/" && r.methods.includes("get"),
  );
  const streamIdx = routes.findIndex(
    (r) => r.path === "/stream" && r.methods.includes("get"),
  );
  const readAllIdx = routes.findIndex(
    (r) => r.path === "/read-all" && r.methods.includes("patch"),
  );
  const markReadIdx = routes.findIndex(
    (r) => r.path === "/:notificationId/read" && r.methods.includes("patch"),
  );
  const deleteIdx = routes.findIndex(
    (r) => r.path === "/:notificationId" && r.methods.includes("delete"),
  );

  assert.notEqual(listIdx, -1);
  assert.notEqual(streamIdx, -1);
  assert.notEqual(readAllIdx, -1);
  assert.notEqual(markReadIdx, -1);
  assert.notEqual(deleteIdx, -1);
  assert.ok(streamIdx < deleteIdx);
  assert.ok(readAllIdx < markReadIdx);
});

test("notifySafely blocks social self-notifications, allows system self-notifications, and swallows DB failures", async () => {
  let createCalls = 0;
  prisma.notifications.create = async (args) => {
    createCalls += 1;
    return defaultNotificationMethods.create(args);
  };

  // Social self-notification -> skipped
  const skipped = await notifySafely({
    recipientId: 1,
    actorId: 1,
    actionType: NotificationActionType.POST_COMMENT,
    entityType: NotificationEntityType.POST,
    entityId: 10,
  });
  assert.equal(skipped, null);
  assert.equal(createCalls, 0);

  // System self-notification -> created
  const welcome = await notifySafely({
    recipientId: 1,
    actorId: 1,
    actionType: NotificationActionType.ACCOUNT_WELCOME,
    entityType: NotificationEntityType.USER,
    entityId: 1,
    content: "Welcome!",
  });
  assert.ok(welcome);
  assert.equal(createCalls, 1);

  // DB error -> swallowed safely
  prisma.notifications.create = async () => {
    throw new Error("DB connection lost");
  };
  const failed = await notifySafely({
    recipientId: 2,
    actorId: 1,
    actionType: NotificationActionType.POST_COMMENT,
    entityType: NotificationEntityType.POST,
    entityId: 10,
  });
  assert.equal(failed, null);
});

test("notifySafely deduplicates POST_REACT and COMMENT_REACT per (recipient, actor, action, entity) while keeping distinct comments", async () => {
  const rows = [];
  let nextId = 1;

  prisma.notifications.findFirst = async ({ where }) =>
    rows.find(
      (r) =>
        r.recipientId === where.recipientId &&
        r.actorId === where.actorId &&
        r.actionType === where.actionType &&
        r.entityType === where.entityType &&
        r.entityId === where.entityId,
    ) ?? null;

  prisma.notifications.create = async ({ data }) => {
    const row = {
      id: nextId++,
      ...data,
      isRead: false,
      createdAt: new Date("2026-12-14T15:00:00.000Z"),
      actor: {
        id: data.actorId,
        name: "Actor",
        username: "actor",
        publicId: "pub",
        image: null,
      },
    };
    rows.push(row);
    return row;
  };

  prisma.notifications.update = async ({ where, data }) => {
    const row = rows.find((r) => r.id === where.id);
    row.content = data.content;
    return { ...row };
  };

  // Attach SSE mock client for recipient 20
  const sseChunks = [];
  sseHub.addClient(20, { write: (chunk) => sseChunks.push(chunk) });

  // First POST_REACT -> creates 1 row + emits SSE
  await notifySafely({
    recipientId: 20,
    actorId: 1,
    actionType: NotificationActionType.POST_REACT,
    entityType: NotificationEntityType.POST,
    entityId: 10,
    content: "reacted with love on your post",
  });
  assert.equal(rows.length, 1);
  assert.equal(sseChunks.length, 1);

  // Switch POST_REACT -> updates existing row in place, NO duplicate row, NO duplicate SSE spam
  await notifySafely({
    recipientId: 20,
    actorId: 1,
    actionType: NotificationActionType.POST_REACT,
    entityType: NotificationEntityType.POST,
    entityId: 10,
    content: "reacted with haha on your post",
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].content, "reacted with haha on your post");
  assert.equal(sseChunks.length, 1);

  // COMMENT_REACT deduplicated too
  await notifySafely({
    recipientId: 20,
    actorId: 1,
    actionType: NotificationActionType.COMMENT_REACT,
    entityType: NotificationEntityType.COMMENT,
    entityId: 7,
    content: "reacted with egg on your comment",
  });
  await notifySafely({
    recipientId: 20,
    actorId: 1,
    actionType: NotificationActionType.COMMENT_REACT,
    entityType: NotificationEntityType.COMMENT,
    entityId: 7,
    content: "reacted with wow on your comment",
  });
  assert.equal(rows.length, 2);
  assert.equal(sseChunks.length, 2);

  // Two comments from same actor -> TWO distinct notifications + 2 SSE events
  await notifySafely({
    recipientId: 20,
    actorId: 1,
    actionType: NotificationActionType.POST_COMMENT,
    entityType: NotificationEntityType.POST,
    entityId: 10,
    content: "commented on your post",
  });
  await notifySafely({
    recipientId: 20,
    actorId: 1,
    actionType: NotificationActionType.POST_COMMENT,
    entityType: NotificationEntityType.POST,
    entityId: 10,
    content: "commented on your post",
  });
  assert.equal(rows.length, 4);
  assert.equal(sseChunks.length, 4);
});

test("notifyGroupModeratorsSafely notifies active owners and admins excluding the actor", async () => {
  prisma.membersOfGroup.findMany = async () => [
    { userId: 1 }, // actor -> excluded
    { userId: 10 },
    { userId: 11 },
  ];

  const notifiedRecipients = [];
  prisma.notifications.create = async ({ data }) => {
    notifiedRecipients.push(data.recipientId);
    return defaultNotificationMethods.create({ data });
  };

  await notifyGroupModeratorsSafely({
    groupId: 5,
    actorId: 1,
    actionType: NotificationActionType.GROUP_JOIN_REQUEST,
    entityType: NotificationEntityType.GROUP,
    entityId: 5,
  });

  assert.deepEqual(notifiedRecipients, [10, 11]);
});

// =========================================================================
// REST APIs: List, Mark Read, Mark All Read, Delete
// =========================================================================

test("listNotifications: supports keyset cursor pagination, isRead filter, unreadCount, and query validation", async () => {
  const rows = [
    {
      id: 1,
      recipientId: 1,
      actorId: 2,
      actionType: "POST_COMMENT",
      entityType: "POST",
      entityId: 10,
      content: "c1",
      isRead: true,
      createdAt: new Date("2026-12-14T15:00:00.000Z"),
      actor: { id: 2, name: "U2", username: "u2", publicId: "p2", image: null },
    },
    {
      id: 2,
      recipientId: 1,
      actorId: 3,
      actionType: "POST_REACT",
      entityType: "POST",
      entityId: 10,
      content: "r1",
      isRead: false,
      createdAt: new Date("2026-12-14T15:01:00.000Z"),
      actor: { id: 3, name: "U3", username: "u3", publicId: "p3", image: null },
    },
    {
      id: 3,
      recipientId: 1,
      actorId: 4,
      actionType: "COMMENT_REPLY",
      entityType: "COMMENT",
      entityId: 7,
      content: "rep",
      isRead: false,
      createdAt: new Date("2026-12-14T15:01:00.000Z"), // tie-break by id desc
      actor: { id: 4, name: "U4", username: "u4", publicId: "p4", image: null },
    },
  ];

  const matches = (row, where) => {
    if (where.recipientId !== undefined && row.recipientId !== where.recipientId)
      return false;
    if (where.isRead !== undefined && row.isRead !== where.isRead) return false;
    if (where.id !== undefined && row.id !== where.id) return false;
    if (where.OR) {
      return where.OR.some((b) => {
        if (b.createdAt?.lt) {
          return row.createdAt.getTime() < b.createdAt.lt.getTime();
        }
        if (b.createdAt instanceof Date && b.id?.lt !== undefined) {
          return (
            row.createdAt.getTime() === b.createdAt.getTime() &&
            row.id < b.id.lt
          );
        }
        return false;
      });
    }
    return true;
  };

  prisma.notifications.findFirst = async ({ where }) =>
    rows.find((r) => matches(r, where)) ?? null;
  prisma.notifications.findMany = async ({ where, take }) =>
    rows
      .filter((r) => matches(r, where))
      .sort((a, b) => {
        const diff = b.createdAt.getTime() - a.createdAt.getTime();
        return diff !== 0 ? diff : b.id - a.id;
      })
      .slice(0, take);
  prisma.notifications.count = async ({ where }) =>
    rows.filter((r) => matches(r, where)).length;

  const page1 = await runController(listNotificationsController, {
    user: { id: 1 },
    query: { isRead: "false", limit: "1" },
  });
  assert.equal(page1.statusCode, 200);
  assert.deepEqual(
    page1.jsonCalls[0].data.notifications.map((n) => n.id),
    [3],
  );
  assert.equal(page1.jsonCalls[0].data.unreadCount, 2);
  assert.equal(page1.jsonCalls[0].data.hasMore, true);
  assert.equal(page1.jsonCalls[0].data.nextCursor, 3);

  const page2 = await runController(listNotificationsController, {
    user: { id: 1 },
    query: { isRead: "false", limit: "1", cursor: "3" },
  });
  assert.deepEqual(
    page2.jsonCalls[0].data.notifications.map((n) => n.id),
    [2],
  );
  assert.equal(page2.jsonCalls[0].data.hasMore, false);
  assert.equal(page2.jsonCalls[0].data.nextCursor, null);

  // Invalid isRead & invalid cursor
  const badIsRead = await runController(listNotificationsController, {
    user: { id: 1 },
    query: { isRead: "maybe" },
  });
  assert.equal(badIsRead.statusCode, 400);

  await assert.rejects(
    () =>
      listNotificationsService({
        currentUserId: 1,
        limit: 10,
        cursor: 999,
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
});

test("markAsRead, markAllAsRead, and deleteNotification enforce ownership and idempotency", async () => {
  // markAsRead -> unread -> updates to read
  prisma.notifications.findFirst = async ({ where }) =>
    where.recipientId === 1 && where.id === 5
      ? { id: 5, recipientId: 1, isRead: false }
      : null;
  prisma.notifications.update = async ({ where, data }) => ({
    id: where.id,
    recipientId: 1,
    isRead: data.isRead,
  });

  const readRes = await runController(markNotificationReadController, {
    user: { id: 1 },
    params: { notificationId: "5" },
  });
  assert.equal(readRes.statusCode, 200);
  assert.equal(readRes.jsonCalls[0].data.isRead, true);

  // markAsRead -> already read -> idempotent without calling update
  let updateCalled = false;
  prisma.notifications.findFirst = async () => ({
    id: 5,
    recipientId: 1,
    isRead: true,
  });
  prisma.notifications.update = async () => {
    updateCalled = true;
    return {};
  };
  const alreadyRead = await markNotificationReadService({
    currentUserId: 1,
    notificationId: 5,
  });
  assert.equal(alreadyRead.isRead, true);
  assert.equal(updateCalled, false);

  // markAsRead -> foreign user -> 404
  prisma.notifications.findFirst = async () => null;
  await assert.rejects(
    () => markNotificationReadService({ currentUserId: 99, notificationId: 5 }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  // markAllAsRead
  prisma.notifications.updateMany = async () => ({ count: 4 });
  const readAllRes = await runController(markAllNotificationsReadController, {
    user: { id: 1 },
  });
  assert.equal(readAllRes.statusCode, 200);
  assert.deepEqual(readAllRes.jsonCalls[0].data, { updatedCount: 4 });

  // deleteNotification -> 200 & 404 on foreign/missing
  prisma.notifications.deleteMany = async ({ where }) =>
    where.recipientId === 1 && where.id === 5 ? { count: 1 } : { count: 0 };
  const delRes = await runController(deleteNotificationController, {
    user: { id: 1 },
    params: { notificationId: "5" },
  });
  assert.equal(delRes.statusCode, 200);
  assert.deepEqual(delRes.jsonCalls[0].data, { notificationId: 5 });

  await assert.rejects(
    () => deleteNotificationService({ currentUserId: 99, notificationId: 5 }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
});

// =========================================================================
// SSE Stream Controller
// =========================================================================

test("streamNotificationsController: sets SSE headers, sends connected + live notification events, and cleans up on close", async () => {
  prisma.notifications.count = async () => 3;

  const req = new EventEmitter();
  req.user = { id: 42 };

  const headers = {};
  const written = [];
  let flushed = false;
  const res = {
    setHeader(name, value) {
      headers[name] = value;
    },
    flushHeaders() {
      flushed = true;
    },
    write(chunk) {
      written.push(chunk);
    },
  };

  await streamNotificationsController(req, res);

  assert.equal(headers["Content-Type"], "text/event-stream; charset=utf-8");
  assert.equal(headers["Cache-Control"], "no-cache, no-transform");
  assert.equal(headers["Connection"], "keep-alive");
  assert.equal(flushed, true);
  assert.equal(sseHub.getClientCount(42), 1);
  assert.ok(written[0].includes("event: connected"));
  assert.ok(written[0].includes('"unreadCount":3'));

  // Push live notification via notifySafely -> delivered to SSE stream
  await notifySafely({
    recipientId: 42,
    actorId: 7,
    actionType: NotificationActionType.FRIEND_REQUEST_RECEIVED,
    entityType: NotificationEntityType.USER,
    entityId: 7,
    content: "sent you a friend request",
  });

  assert.equal(written.length, 2);
  assert.ok(written[1].includes("event: notification"));
  assert.ok(written[1].includes("FRIEND_REQUEST_RECEIVED"));

  // Client disconnects -> removed from sseHub
  req.emit("close");
  assert.equal(sseHub.getClientCount(42), 0);
});

// =========================================================================
// Integration Trigger Checks across Existing Services
// =========================================================================

test("existing domain services trigger notifications on comment, reply, react, friend request, and group post review", async () => {
  const emitted = [];
  prisma.notifications.create = async ({ data }) => {
    emitted.push(data);
    return defaultNotificationMethods.create({ data });
  };

  // 1. Comment
  PostRepository.prototype.findPostAccessData = async () => ({
    id: 10,
    userId: 20,
    isPrivate: false,
    deletedAt: null,
    status: PostStatus.approved,
    author: { id: 20, profile: { isPrivate: false } },
    group: null,
    parentPostId: null,
  });
  CommentRepository.prototype.createCommentAndIncrementCount = async () => ({
    id: 101,
    postId: 10,
    userId: 1,
    content: "hi",
  });
  await createCommentService({ currentUserId: 1, postId: 10, content: "hi" });

  // 2. Reply
  CommentRepository.prototype.findByIdWithImage = async () => ({
    id: 101,
    postId: 10,
    userId: 30,
  });
  CommentRepository.prototype.createReplyAndIncrementCounts = async () => ({
    id: 102,
    postId: 10,
    parentCommentId: 101,
    userId: 1,
    content: "reply",
  });
  await createReplyService({
    currentUserId: 1,
    postId: 10,
    parentCommentId: 101,
    content: "reply",
  });

  // 3. Post React & Comment React
  ReactRepository.prototype.toggleReact = async () => ({
    action: "added",
    react: { id: 1, reactType: ReactType.love },
    counts: {},
  });
  await toggleReactService({
    currentUserId: 1,
    postId: 10,
    reactType: ReactType.love,
  });

  ReactRepository.prototype.toggleCommentReact = async () => ({
    action: "added",
    react: { id: 2, reactType: ReactType.egg },
    counts: {},
  });
  await toggleCommentReactService({
    currentUserId: 1,
    postId: 10,
    commentId: 101,
    reactType: ReactType.egg,
  });

  // 4. Friend request
  prisma.user = { findUnique: async () => ({ id: 40 }) };
  const UserRepository = require("../src/Repositories/user.repository").default;
  const origFindById = UserRepository.prototype.findById;
  UserRepository.prototype.findById = async () => ({ id: 40 });
  FriendRepository.prototype.getFriendshipStatus = async () => null;
  FriendRepository.prototype.sendRequest = async () => ({ id: 1 });
  await sendRequestService(1, 40);
  UserRepository.prototype.findById = origFindById;

  // 5. Group post approved
  GroupRepository.prototype.getGroup = async () => ({ id: 5 });
  GroupRepository.prototype.getMember = async () => ({ role: GroupRole.admin });
  PostRepository.prototype.findGroupPostForReview = async () => ({
    id: 10,
    groupId: 5,
    status: PostStatus.pending,
    deletedAt: null,
  });
  PostRepository.prototype.updatePendingGroupPostStatus = async () => ({
    id: 10,
    groupId: 5,
    userId: 50,
    status: PostStatus.approved,
  });
  await updateGroupPostStatusService({
    groupId: 5,
    postId: 10,
    actorId: 1,
    status: PostStatus.approved,
  });

  assert.deepEqual(
    emitted.map((e) => [e.actionType, e.recipientId, e.actorId]),
    [
      [NotificationActionType.POST_COMMENT, 20, 1],
      [NotificationActionType.COMMENT_REPLY, 30, 1],
      [NotificationActionType.POST_REACT, 20, 1],
      [NotificationActionType.COMMENT_REACT, 30, 1],
      [NotificationActionType.FRIEND_REQUEST_RECEIVED, 40, 1],
      [NotificationActionType.GROUP_POST_APPROVED, 50, 1],
    ],
  );
});
