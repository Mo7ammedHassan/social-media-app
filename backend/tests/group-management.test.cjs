require("ts-node").register({ files: true });

process.env.NODE_ENV ||= "test";
process.env.JWT_TOKEN_SECRET_KEY ||= "test-access-secret";
process.env.JWT_REFRESH_SECRET_KEY ||= "test-refresh-secret";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { afterEach, test } = require("node:test");

const defaultGroupMethods = {
  findUnique: async () => null,
  findMany: async () => [],
  update: async (args) => ({ id: args.where.id, ...args.data, cover: null }),
};

const defaultMembersMethods = {
  findFirst: async () => null,
  findMany: async () => [],
  updateMany: async () => ({ count: 1 }),
};

const defaultJoinRequestMethods = {
  findMany: async () => [],
  deleteMany: async () => ({ count: 1 }),
};

const defaultImageMethods = {
  create: async (args) => ({ id: 900, ...args.data }),
  deleteMany: async () => ({ count: 1 }),
};

const defaultNotificationsMethods = {
  create: async (args) => ({ id: 1, ...args.data }),
};

const prisma = {
  group: { ...defaultGroupMethods },
  membersOfGroup: { ...defaultMembersMethods },
  groupJoinRequest: { ...defaultJoinRequestMethods },
  image: { ...defaultImageMethods },
  notifications: { ...defaultNotificationsMethods },
  notificationSettings: { findUnique: async () => null },
  $transaction: async (cb) => cb(prisma),
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const GroupRole = require("../src/enums/group-role").default;
const groupRouter = require("../src/apis/group/router").default;
const cancelGroupRequestController = require(
  "../src/apis/group/group-management/cancel-group-request/controller",
).default;
const updateGroupController = require(
  "../src/apis/group/group-management/update-group/controller",
).default;
const transferOwnershipController = require(
  "../src/apis/group/group-management/transfer-ownership/controller",
).default;
const removeMemberController = require(
  "../src/apis/group/group-management/remove-member/controller",
).default;
const myGroupsController = require(
  "../src/apis/group/group-management/my-groups/controller",
).default;
const searchGroupsController = require(
  "../src/apis/group/group-management/search-groups/controller",
).default;
const AppError = require("../src/utils/app-error").default;

const tempFiles = [];

const createTempFile = async (prefix) => {
  const filePath = path.join(
    os.tmpdir(),
    `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}.png`,
  );
  await fs.writeFile(filePath, Buffer.alloc(32, 1));
  tempFiles.push(filePath);
  return filePath;
};

const fileExists = async (filePath) => {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

afterEach(async () => {
  Object.assign(prisma.group, defaultGroupMethods);
  Object.assign(prisma.membersOfGroup, defaultMembersMethods);
  Object.assign(prisma.groupJoinRequest, defaultJoinRequestMethods);
  Object.assign(prisma.image, defaultImageMethods);
  Object.assign(prisma.notifications, defaultNotificationsMethods);
  prisma.$transaction = async (cb) => cb(prisma);

  while (tempFiles.length > 0) {
    await fs.rm(tempFiles.pop(), { force: true });
  }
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

test("1. groupRouter registers static /my-groups and /search before /:groupId routes", () => {
  const routes = groupRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
    }));

  const findIndex = (targetPath, method) =>
    routes.findIndex(
      (r) => r.path === targetPath && r.methods.includes(method),
    );

  const myGroupsIdx = findIndex("/my-groups", "get");
  const searchIdx = findIndex("/search", "get");
  const updateGroupIdx = findIndex("/:groupId", "patch");
  const transferIdx = findIndex(
    "/:groupId/transfer-ownership/:targetUserId",
    "patch",
  );
  const removeMemberIdx = findIndex("/:groupId/members/:targetUserId", "delete");
  const cancelReqIdx = findIndex("/:groupId/cancel-request", "delete");

  for (const idx of [
    myGroupsIdx,
    searchIdx,
    updateGroupIdx,
    transferIdx,
    removeMemberIdx,
    cancelReqIdx,
  ]) {
    assert.ok(idx !== -1);
  }

  assert.ok(myGroupsIdx < updateGroupIdx);
  assert.ok(searchIdx < updateGroupIdx);
});

test("2. cancelGroupRequest enforces groupId + caller ownership on pending requests", async () => {
  let deleteArgs;
  prisma.group.findUnique = async () => ({ id: 5, name: "Dev Group" });
  prisma.groupJoinRequest.deleteMany = async (args) => {
    deleteArgs = args;
    return { count: 1 };
  };

  const res = await runController(cancelGroupRequestController, {
    params: { groupId: "5" },
    user: { id: 42, role: "user", email: "u42@example.com" },
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(deleteArgs.where, {
    groupId: 5,
    userId: 42,
    status: "pending",
  });

  prisma.groupJoinRequest.deleteMany = async () => ({ count: 0 });
  await assert.rejects(
    () =>
      runController(cancelGroupRequestController, {
        params: { groupId: "5" },
        user: { id: 42, role: "user", email: "u42@example.com" },
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  await assert.rejects(
    () =>
      runController(cancelGroupRequestController, {
        params: { groupId: "abc" },
        user: { id: 42, role: "user", email: "u42@example.com" },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
});

test("3. updateGroup allows owner/admin, replaces/removes cover on disk, and cleans up on errors", async () => {
  const oldCover = await createTempFile("old-group-cover");
  const newCover = await createTempFile("new-group-cover");
  const deletedCoverIds = [];

  prisma.group.findUnique = async () => ({
    id: 7,
    name: "Old Name",
    coverId: 300,
    cover: { id: 300, filePath: oldCover },
  });
  prisma.membersOfGroup.findFirst = async () => ({ role: GroupRole.admin });
  prisma.image.create = async (args) => ({ id: 301, ...args.data });
  prisma.group.update = async (args) => ({
    id: 7,
    name: args.data.name,
    isPrivate: args.data.isPrivate,
    cover: { id: 301, filePath: newCover },
  });
  prisma.image.deleteMany = async (args) => {
    deletedCoverIds.push(args.where.id);
    return { count: 1 };
  };

  const res = await runController(updateGroupController, {
    params: { groupId: "7" },
    user: { id: 10, role: "user", email: "u10@example.com" },
    body: { name: "Updated Group", isPrivate: "true" },
    file: {
      path: newCover,
      filename: path.basename(newCover),
      mimetype: "image/png",
      size: 1000,
    },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.group.name, "Updated Group");
  assert.equal(res.jsonCalls[0].data.group.isPrivate, true);
  assert.deepEqual(deletedCoverIds, [300]);
  assert.equal(await fileExists(oldCover), false);
  assert.equal(await fileExists(newCover), true);

  // Regular member -> 403 + cleans up uploaded cover
  const rejectedCover = await createTempFile("member-rejected-cover");
  prisma.membersOfGroup.findFirst = async () => ({ role: GroupRole.member });
  await assert.rejects(
    () =>
      runController(updateGroupController, {
        params: { groupId: "7" },
        user: { id: 11, role: "user", email: "u11@example.com" },
        body: { name: "Hack" },
        file: {
          path: rejectedCover,
          filename: path.basename(rejectedCover),
          mimetype: "image/png",
          size: 500,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
  assert.equal(await fileExists(rejectedCover), false);

  // removeCover + file together -> 400 + cleans up uploaded cover
  const conflictCover = await createTempFile("conflict-cover");
  await assert.rejects(
    () =>
      runController(updateGroupController, {
        params: { groupId: "7" },
        user: { id: 10, role: "user", email: "u10@example.com" },
        body: { removeCover: "true" },
        file: {
          path: conflictCover,
          filename: path.basename(conflictCover),
          mimetype: "image/png",
          size: 500,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  assert.equal(await fileExists(conflictCover), false);

  // Empty body & no file -> 400
  await assert.rejects(
    () =>
      runController(updateGroupController, {
        params: { groupId: "7" },
        user: { id: 10, role: "user", email: "u10@example.com" },
        body: {},
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
});

test("4. transferOwnership atomically swaps owner, notifies target, and rolls back if target leaves mid-tx", async () => {
  const notifications = [];
  prisma.group.findUnique = async () => ({ id: 8 });
  prisma.membersOfGroup.findFirst = async (args) => {
    if (args.where.userId === 1) return { role: GroupRole.owner };
    if (args.where.userId === 2) return { role: GroupRole.member };
    return null;
  };
  prisma.membersOfGroup.updateMany = async () => ({ count: 1 });
  prisma.notifications.create = async (args) => {
    notifications.push(args.data);
    return { id: 1, ...args.data };
  };

  const res = await runController(transferOwnershipController, {
    params: { groupId: "8", targetUserId: "2" },
    user: { id: 1, role: "user", email: "owner@example.com" },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].actionType, "GROUP_ROLE_UPDATED");
  assert.equal(notifications[0].recipientId, 2);

  // Target leaves mid-transaction -> rolls back via thrown sentinel and returns 404
  let callIndex = 0;
  let rolledBack = false;
  prisma.$transaction = async (cb) => {
    try {
      return await cb(prisma);
    } catch (err) {
      rolledBack = true;
      throw err;
    }
  };
  prisma.membersOfGroup.updateMany = async () => {
    callIndex++;
    return { count: callIndex === 1 ? 1 : 0 };
  };
  await assert.rejects(
    () =>
      runController(transferOwnershipController, {
        params: { groupId: "8", targetUserId: "2" },
        user: { id: 1, role: "user", email: "owner@example.com" },
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
  assert.equal(rolledBack, true);

  // Non-owner -> 403
  prisma.membersOfGroup.findFirst = async (args) => {
    if (args.where.userId === 3) return { role: GroupRole.admin };
    return { role: GroupRole.member };
  };
  await assert.rejects(
    () =>
      runController(transferOwnershipController, {
        params: { groupId: "8", targetUserId: "2" },
        user: { id: 3, role: "user", email: "admin@example.com" },
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

test("5. removeMember enforces role hierarchy (owner > admin > member)", async () => {
  prisma.group.findUnique = async () => ({ id: 9 });

  // Admin cannot kick another admin -> 403
  prisma.membersOfGroup.findFirst = async (args) => {
    if (args.where.userId === 1) return { role: GroupRole.admin };
    if (args.where.userId === 2) return { role: GroupRole.admin };
    return null;
  };
  await assert.rejects(
    () =>
      runController(removeMemberController, {
        params: { groupId: "9", targetUserId: "2" },
        user: { id: 1, role: "user", email: "a1@example.com" },
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  // Admin cannot kick owner -> 403
  prisma.membersOfGroup.findFirst = async (args) => {
    if (args.where.userId === 1) return { role: GroupRole.admin };
    if (args.where.userId === 2) return { role: GroupRole.owner };
    return null;
  };
  await assert.rejects(
    () =>
      runController(removeMemberController, {
        params: { groupId: "9", targetUserId: "2" },
        user: { id: 1, role: "user", email: "a1@example.com" },
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  // Self kick -> 400
  await assert.rejects(
    () =>
      runController(removeMemberController, {
        params: { groupId: "9", targetUserId: "1" },
        user: { id: 1, role: "user", email: "a1@example.com" },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  // Owner removes admin -> 200
  let kickedArgs;
  prisma.membersOfGroup.findFirst = async (args) => {
    if (args.where.userId === 1) return { role: GroupRole.owner };
    if (args.where.userId === 2) return { role: GroupRole.admin };
    return null;
  };
  prisma.membersOfGroup.updateMany = async (args) => {
    kickedArgs = args;
    return { count: 1 };
  };
  const res = await runController(removeMemberController, {
    params: { groupId: "9", targetUserId: "2" },
    user: { id: 1, role: "user", email: "owner@example.com" },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(kickedArgs.where.userId, 2);
  assert.ok(kickedArgs.data.leavedAt instanceof Date);
});

test("6. myGroups and searchGroups support cursor pagination and batched statuses", async () => {
  prisma.membersOfGroup.findMany = async (args) => {
    assert.equal(args.take, 3);
    assert.deepEqual(args.cursor, { id: 50 });
    return [
      {
        id: 40,
        role: GroupRole.owner,
        joinedAt: new Date("2026-12-01T00:00:00.000Z"),
        group: { id: 100, name: "Node Devs" },
      },
      {
        id: 35,
        role: GroupRole.member,
        joinedAt: new Date("2026-12-02T00:00:00.000Z"),
        group: { id: 101, name: "TS Devs" },
      },
      {
        id: 30,
        role: GroupRole.member,
        joinedAt: new Date("2026-12-03T00:00:00.000Z"),
        group: { id: 102, name: "Extra" },
      },
    ];
  };

  const myRes = await runController(myGroupsController, {
    user: { id: 1, role: "user", email: "u1@example.com" },
    query: { limit: "2", cursor: "50" },
  });
  assert.equal(myRes.statusCode, 200);
  assert.equal(myRes.jsonCalls[0].data.groups.length, 2);
  assert.equal(myRes.jsonCalls[0].data.hasMore, true);
  assert.equal(myRes.jsonCalls[0].data.nextCursor, 35);
  assert.equal(myRes.jsonCalls[0].data.groups[0].role, GroupRole.owner);

  // searchGroups
  prisma.group.findMany = async () => [
    { id: 200, name: "React Egypt", description: "Frontend", isPrivate: false },
    { id: 199, name: "React Native", description: "Mobile", isPrivate: true },
  ];
  prisma.membersOfGroup.findMany = async () => [
    { groupId: 200, role: GroupRole.member },
  ];
  prisma.groupJoinRequest.findMany = async () => [
    { groupId: 199, status: "pending" },
  ];

  const searchRes = await runController(searchGroupsController, {
    user: { id: 1, role: "user", email: "u1@example.com" },
    query: { q: "  React  ", limit: "10" },
  });
  assert.equal(searchRes.statusCode, 200);
  assert.equal(searchRes.jsonCalls[0].data.groups[0].membershipRole, "member");
  assert.equal(searchRes.jsonCalls[0].data.groups[0].joinRequestStatus, null);
  assert.equal(searchRes.jsonCalls[0].data.groups[1].membershipRole, null);
  assert.equal(searchRes.jsonCalls[0].data.groups[1].joinRequestStatus, "pending");

  await assert.rejects(
    () =>
      runController(searchGroupsController, {
        user: { id: 1, role: "user", email: "u1@example.com" },
        query: { q: "  " },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
});
