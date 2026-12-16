require("ts-node").register({ files: true });

process.env.NODE_ENV ||= "test";
process.env.JWT_TOKEN_SECRET_KEY ||= "test-access-secret";
process.env.JWT_REFRESH_SECRET_KEY ||= "test-refresh-secret";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");

const defaultSettingsRow = (userId, overrides = {}) => ({
  id: 1,
  userId,
  inAppEnabled: true,
  comments: true,
  reacts: true,
  shares: true,
  friendRequests: true,
  groups: true,
  securityAlerts: true,
  createdAt: new Date("2026-12-16T20:00:00.000Z"),
  updatedAt: new Date("2026-12-16T20:00:00.000Z"),
  ...overrides,
});

const defaultNotificationMethods = {
  create: async (args) => ({
    id: 10,
    ...args.data,
    isRead: false,
    createdAt: new Date("2026-12-16T20:00:00.000Z"),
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
  update: async (args) => ({ id: args.where.id, ...args.data }),
  updateMany: async () => ({ count: 0 }),
  deleteMany: async () => ({ count: 0 }),
};

const defaultSettingsMethods = {
  findUnique: async () => null,
  upsert: async (args) =>
    defaultSettingsRow(args.where.userId, args.update ?? args.create),
};

const prisma = {
  notifications: { ...defaultNotificationMethods },
  notificationSettings: { ...defaultSettingsMethods },
  membersOfGroup: { findFirst: async () => null, findMany: async () => [] },
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const {
  NotificationActionType,
  NotificationEntityType,
} = require("../src/enums/notification.enum");
const notificationsRouter = require("../src/apis/notifications/router").default;
const {
  NOTIFICATION_ACTION_PREFERENCE_MAP,
  isNotificationEnabledForSettings,
  notifySafely,
} = require("../src/apis/notifications/notify");
const sseHub = require("../src/apis/notifications/sse-hub").default;
const {
  DEFAULT_NOTIFICATION_SETTINGS,
} = require("../src/Repositories/notification-settings.repository");
const getSettingsController = require(
  "../src/apis/notifications/settings/get-settings/controller",
).default;
const updateSettingsController = require(
  "../src/apis/notifications/settings/update-settings/controller",
).default;
const { updateNotificationSettingsSchema } = require(
  "../src/apis/notifications/settings/update-settings/validation",
);
const resetSettingsController = require(
  "../src/apis/notifications/settings/reset-settings/controller",
).default;
const AppError = require("../src/utils/app-error").default;
const validate = require("../src/middlewares/validate-body.middleware").default;

const originalEmitToUser = sseHub.emitToUser;

afterEach(() => {
  Object.assign(prisma.notifications, defaultNotificationMethods);
  Object.assign(prisma.notificationSettings, defaultSettingsMethods);
  sseHub.emitToUser = originalEmitToUser;
});

const runMiddleware = (middleware, req) =>
  new Promise((resolve) => {
    middleware(req, {}, (err) => {
      resolve(err ?? null);
    });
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

test("1. notificationsRouter registers settings routes before /:notificationId routes", () => {
  const layers = notificationsRouter.stack.filter((layer) => layer.route);
  const routes = layers.map((layer) => ({
    path: layer.route.path,
    methods: Object.keys(layer.route.methods),
    stackLength: layer.route.stack.length,
  }));

  const getSettingsIdx = routes.findIndex(
    (r) => r.path === "/settings" && r.methods.includes("get"),
  );
  const patchSettingsIdx = routes.findIndex(
    (r) => r.path === "/settings" && r.methods.includes("patch"),
  );
  const resetSettingsIdx = routes.findIndex(
    (r) => r.path === "/settings/reset" && r.methods.includes("post"),
  );
  const readIdx = routes.findIndex(
    (r) => r.path === "/:notificationId/read" && r.methods.includes("patch"),
  );
  const deleteIdx = routes.findIndex(
    (r) => r.path === "/:notificationId" && r.methods.includes("delete"),
  );

  assert.ok(getSettingsIdx !== -1);
  assert.ok(patchSettingsIdx !== -1);
  assert.ok(resetSettingsIdx !== -1);
  assert.equal(routes[patchSettingsIdx].stackLength, 2);
  assert.ok(getSettingsIdx < readIdx);
  assert.ok(patchSettingsIdx < readIdx);
  assert.ok(resetSettingsIdx < readIdx);
  assert.ok(resetSettingsIdx < deleteIdx);
});

test("2. NOTIFICATION_ACTION_PREFERENCE_MAP covers every NotificationActionType", () => {
  for (const action of Object.values(NotificationActionType)) {
    assert.ok(
      NOTIFICATION_ACTION_PREFERENCE_MAP[action],
      `Missing preference mapping for ${action}`,
    );
  }
});

test("3. isNotificationEnabledForSettings evaluates null, master toggle, and category flags", () => {
  assert.equal(
    isNotificationEnabledForSettings(NotificationActionType.POST_COMMENT, null),
    true,
  );

  assert.equal(
    isNotificationEnabledForSettings(
      NotificationActionType.POST_COMMENT,
      defaultSettingsRow(1, { inAppEnabled: false }),
    ),
    false,
  );

  assert.equal(
    isNotificationEnabledForSettings(
      NotificationActionType.POST_COMMENT,
      defaultSettingsRow(1, { comments: false }),
    ),
    false,
  );

  assert.equal(
    isNotificationEnabledForSettings(
      NotificationActionType.POST_REACT,
      defaultSettingsRow(1, { comments: false }),
    ),
    true,
  );
});

test("4. GET /notifications/settings returns lazily initialized defaults", async () => {
  let receivedArgs;
  prisma.notificationSettings.upsert = async (args) => {
    receivedArgs = args;
    return defaultSettingsRow(args.where.userId);
  };

  const res = await runController(getSettingsController, {
    user: { id: 12, role: "user", email: "u12@example.com" },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].success, true);
  assert.deepEqual(receivedArgs.where, { userId: 12 });
  assert.equal(res.jsonCalls[0].data.settings.inAppEnabled, true);
  assert.equal(res.jsonCalls[0].data.settings.comments, true);
});

test("5. PATCH /notifications/settings validates input and upserts partial updates", async () => {
  for (const badBody of [
    {},
    { comments: "yes" },
    { unknownKey: true },
  ]) {
    const err = await runMiddleware(validate(updateNotificationSettingsSchema), {
      body: badBody,
    });
    assert.ok(err instanceof AppError);
    assert.equal(err.statusCode, 400);
  }

  let upsertArgs;
  prisma.notificationSettings.upsert = async (args) => {
    upsertArgs = args;
    return defaultSettingsRow(args.where.userId, args.update);
  };

  const res = await runController(updateSettingsController, {
    user: { id: 15, role: "user", email: "u15@example.com" },
    body: { comments: false, reacts: false },
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(upsertArgs.update, { comments: false, reacts: false });
  assert.deepEqual(upsertArgs.create, {
    userId: 15,
    comments: false,
    reacts: false,
  });
  assert.equal(res.jsonCalls[0].data.settings.comments, false);
  assert.equal(res.jsonCalls[0].data.settings.reacts, false);
  assert.equal(res.jsonCalls[0].data.settings.shares, true);
});

test("6. POST /notifications/settings/reset restores all defaults to true", async () => {
  let upsertArgs;
  prisma.notificationSettings.upsert = async (args) => {
    upsertArgs = args;
    return defaultSettingsRow(args.where.userId, args.update);
  };

  const res = await runController(resetSettingsController, {
    user: { id: 20, role: "user", email: "u20@example.com" },
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(upsertArgs.update, DEFAULT_NOTIFICATION_SETTINGS);
  assert.equal(res.jsonCalls[0].data.settings.inAppEnabled, true);
  assert.equal(res.jsonCalls[0].data.settings.securityAlerts, true);
});

test("7. notifySafely respects user preferences and suppresses disabled categories and master toggle", async () => {
  let createdCount = 0;
  let emittedCount = 0;

  prisma.notifications.create = async (args) => {
    createdCount++;
    return { id: createdCount, ...args.data };
  };
  sseHub.emitToUser = () => {
    emittedCount++;
  };

  // Category disabled -> suppressed
  prisma.notificationSettings.findUnique = async () =>
    defaultSettingsRow(2, { comments: false });
  const suppressedCategory = await notifySafely({
    recipientId: 2,
    actorId: 1,
    actionType: NotificationActionType.POST_COMMENT,
    entityType: NotificationEntityType.POST,
    entityId: 99,
  });
  assert.equal(suppressedCategory, null);
  assert.equal(createdCount, 0);
  assert.equal(emittedCount, 0);

  // Master toggle disabled -> suppressed even for system security alert
  prisma.notificationSettings.findUnique = async () =>
    defaultSettingsRow(2, { inAppEnabled: false });
  const suppressedMaster = await notifySafely({
    recipientId: 2,
    actorId: 2,
    actionType: NotificationActionType.NEW_LOGIN,
    entityType: NotificationEntityType.USER,
    entityId: 2,
  });
  assert.equal(suppressedMaster, null);
  assert.equal(createdCount, 0);
  assert.equal(emittedCount, 0);

  // No settings row -> delivered by default
  prisma.notificationSettings.findUnique = async () => null;
  const deliveredDefault = await notifySafely({
    recipientId: 2,
    actorId: 1,
    actionType: NotificationActionType.POST_SHARED,
    entityType: NotificationEntityType.POST,
    entityId: 99,
  });
  assert.ok(deliveredDefault);
  assert.equal(createdCount, 1);
  assert.equal(emittedCount, 1);
});
