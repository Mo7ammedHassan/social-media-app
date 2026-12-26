require("ts-node").register({ files: true });

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");

const defaultPostMethods = {
  findUnique: async () => null,
  findFirst: async () => null,
  findMany: async () => [],
  create: async (args) => ({ id: 100, ...args.data }),
  update: async (args) => args,
  updateMany: async () => ({ count: 0 }),
};

const prisma = {
  post: { ...defaultPostMethods },
  $transaction: async (work) => work({ post: prisma.post }),
};
const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const PostRepositoryModule = require("../src/Repositories/post.repository");
const PostRepository = PostRepositoryModule.default;
const { PostStatus, PostType } = PostRepositoryModule;
const GroupRepository = require("../src/Repositories/group.repository").default;
const FriendRepository = require("../src/Repositories/friends.repository").default;
const GroupRole = require("../src/enums/group-role").default;
const AppError = require("../src/utils/app-error").default;
const createShare = require("../src/apis/posts/share-post/service").default;
const createShareController = require("../src/apis/posts/share-post/controller").default;
const softDeletePostService = require("../src/apis/posts/soft-delete/service").default;
const updatePostService = require("../src/apis/posts/update-post/service").default;
const { createShareSchema } = require("../src/apis/posts/share-post/validation");
const postRouter = require("../src/apis/posts/post.route").default;

const originalPostMethods = {
  findShareSourcePost: PostRepository.prototype.findShareSourcePost,
  createShareAndIncrementRoot: PostRepository.prototype.createShareAndIncrementRoot,
  findPostAccessData: PostRepository.prototype.findPostAccessData,
  postDetailsById: PostRepository.prototype.postDetailsById,
  updateShareComment: PostRepository.prototype.updateShareComment,
  update: PostRepository.prototype.update,
};
const originalGroupMethods = {
  getMember: GroupRepository.prototype.getMember,
  getGroup: GroupRepository.prototype.getGroup,
};
const originalFriendMethods = {
  areAcceptedFriends: FriendRepository.prototype.areAcceptedFriends,
};

afterEach(() => {
  Object.assign(PostRepository.prototype, originalPostMethods);
  Object.assign(GroupRepository.prototype, originalGroupMethods);
  Object.assign(FriendRepository.prototype, originalFriendMethods);
  prisma.post = { ...defaultPostMethods };
  prisma.$transaction = async (work) => work({ post: prisma.post });
});

const post = (id, overrides = {}) => ({
  id,
  userId: 2,
  type: PostType.normal,
  status: PostStatus.approved,
  deletedAt: null,
  isPrivate: false,
  groupId: null,
  parentPostId: null,
  sharedFromPostId: null,
  author: { profile: { isPrivate: false } },
  group: null,
  ...overrides,
});

const hydrateNode = (item) => {
  if (!item) return null;
  return {
    id: item.id,
    userId: item.userId,
    type: item.type,
    status: item.status,
    deletedAt: item.deletedAt,
    isPrivate: item.isPrivate,
    groupId: item.groupId,
    parentPostId: item.parentPostId,
    sharedFromPostId: item.sharedFromPostId,
    author: item.author,
    group: item.group,
  };
};

const configure = (posts, options = {}) => {
  const byId = new Map(posts.map((item) => [item.id, item]));
  const shareCounts = new Map(posts.map((item) => [item.id, options.initialShareCounts?.[item.id] ?? 0]));
  const createdShares = [];
  const incrementCalls = [];
  const counters = { findUniqueCalls: 0, accessDataCalls: 0 };

  PostRepository.prototype.findPostAccessData = async (id) => {
    counters.accessDataCalls++;
    const item = byId.get(id);
    if (!item) return null;
    return {
      id: item.id,
      userId: item.userId,
      isPrivate: item.isPrivate,
      deletedAt: item.deletedAt,
      status: item.status,
      author: {
        id: item.userId,
        profile: item.author?.profile
          ? { isPrivate: Boolean(item.author.profile.isPrivate) }
          : null,
      },
      group: item.groupId !== null ? { id: item.groupId, isPrivate: Boolean(item.group?.isPrivate) } : null,
      parentPostId: item.parentPostId,
    };
  };

  FriendRepository.prototype.areAcceptedFriends = async () =>
    "canView" in options ? options.canView : true;

  GroupRepository.prototype.getMember = async (groupId) => {
    if (options.memberByGroup && groupId in options.memberByGroup) {
      return options.memberByGroup[groupId];
    }
    return "member" in options ? options.member : { role: GroupRole.member };
  };

  GroupRepository.prototype.getGroup = async (groupId) => {
    if (options.groupById && groupId in options.groupById) {
      return options.groupById[groupId];
    }
    return "group" in options
      ? options.group
      : { id: groupId, isPrivate: false, canAnyOneWritePost: true };
  };

  let nextId = 100;
  prisma.post = {
    findUnique: async ({ where, select }) => {
      counters.findUniqueCalls++;
      const item = byId.get(where.id);
      if (!item) return null;
      const result = hydrateNode(item);
      if (select?.parentPost) {
        result.parentPost =
          item.parentPostId !== null ? hydrateNode(byId.get(item.parentPostId)) : null;
      }
      if (select?.sharedFromPost) {
        result.sharedFromPost =
          item.sharedFromPostId !== null ? hydrateNode(byId.get(item.sharedFromPostId)) : null;
      }
      return result;
    },
    findFirst: async ({ where }) => {
      const item = byId.get(where.id);
      if (!item) return null;
      if ("deletedAt" in where && item.deletedAt !== where.deletedAt) return null;
      if ("status" in where && item.status !== where.status) return null;
      return { id: item.id };
    },
    create: async ({ data }) => {
      const created = { id: nextId++, ...data };
      createdShares.push(created);
      return created;
    },
    update: async (args) => {
      incrementCalls.push(args);
      const current = shareCounts.get(args.where.id) ?? 0;
      const updatedCount = current + (args.data.shareCount?.increment ?? 0);
      shareCounts.set(args.where.id, updatedCount);
      return { id: args.where.id, shareCount: updatedCount };
    },
    updateMany: async (args) => {
      const item = byId.get(args.where.id);
      if (!item) return { count: 0 };
      if ("deletedAt" in args.where && item.deletedAt !== args.where.deletedAt) return { count: 0 };
      if ("status" in args.where && item.status !== args.where.status) return { count: 0 };
      if (args.data.shareCount?.increment) {
        incrementCalls.push(args);
        const current = shareCounts.get(args.where.id) ?? 0;
        shareCounts.set(args.where.id, current + args.data.shareCount.increment);
      }
      if (args.data.shareCount?.decrement) {
        const current = shareCounts.get(args.where.id) ?? 0;
        if (args.where.shareCount?.gte !== undefined && current < args.where.shareCount.gte) {
          return { count: 0 };
        }
        shareCounts.set(args.where.id, current - args.data.shareCount.decrement);
      }
      if (args.data.deletedAt !== undefined) {
        item.deletedAt = args.data.deletedAt;
      }
      return { count: 1 };
    },
  };
  prisma.$transaction = async (work) => work({ post: prisma.post });

  return { createdShares, incrementCalls, shareCounts, byId, counters };
};

test("1. shares an original post to profile with parentPostId=root, sharedFromPostId=null, and approved status", async () => {
  const root = post(1);
  const state = configure([root]);

  const share = await createShare({
    sourcePostId: 1,
    userId: 9,
    groupId: null,
    commentOnPost: "Worth reading",
  });

  assert.equal(share.userId, 9);
  assert.equal(share.type, PostType.shared);
  assert.equal(share.groupId, null);
  assert.equal(share.status, PostStatus.approved);
  assert.equal(share.parentPostId, 1);
  assert.equal(share.sharedFromPostId, null);
  assert.equal(share.commentOnPost, "Worth reading");
  assert.equal(state.shareCounts.get(1), 1);

  const withoutComment = await createShare({ sourcePostId: 1, userId: 10, groupId: null });
  assert.equal(withoutComment.commentOnPost, undefined);
  assert.equal(state.shareCounts.get(1), 2);
});

test("2. shares an original post to a group following group-post creation rules", async () => {
  configure([post(1)], {
    member: { role: GroupRole.owner },
    group: { id: 10, isPrivate: false, canAnyOneWritePost: false },
  });
  assert.equal((await createShare({ sourcePostId: 1, userId: 9, groupId: 10 })).status, PostStatus.approved);

  configure([post(1)], {
    member: { role: GroupRole.admin },
    group: { id: 10, isPrivate: false, canAnyOneWritePost: false },
  });
  assert.equal((await createShare({ sourcePostId: 1, userId: 9, groupId: 10 })).status, PostStatus.approved);

  configure([post(1)], {
    member: { role: GroupRole.member },
    group: { id: 10, isPrivate: false, canAnyOneWritePost: true },
  });
  assert.equal((await createShare({ sourcePostId: 1, userId: 9, groupId: 10 })).status, PostStatus.approved);

  const pendingState = configure([post(1)], {
    member: { role: GroupRole.member },
    group: { id: 10, isPrivate: false, canAnyOneWritePost: false },
  });
  const pendingMemberShare = await createShare({ sourcePostId: 1, userId: 9, groupId: 10 });
  assert.equal(pendingMemberShare.status, PostStatus.pending);
  assert.equal(pendingMemberShare.groupId, 10);
  assert.equal(pendingState.shareCounts.get(1), 0);
  assert.equal(pendingState.incrementCalls.length, 0);

  const nonMemberState = configure([post(1)], {
    member: null,
    group: { id: 10, isPrivate: false, canAnyOneWritePost: true },
  });
  const publicNonMemberShare = await createShare({ sourcePostId: 1, userId: 9, groupId: 10 });
  assert.equal(publicNonMemberShare.status, PostStatus.pending);
  assert.equal(nonMemberState.shareCounts.get(1), 0);
  assert.equal(nonMemberState.incrementCalls.length, 0);
});

test("3-6. sharing existing shares (B->A, C->B, D->C) sets parentPostId=root, sharedFromPostId=immediate source, increments only root, and executes O(1) single read query", async () => {
  const postA = post(1);
  const postB = post(2, { userId: 3, type: PostType.shared, parentPostId: 1, sharedFromPostId: null });
  const postC = post(3, { userId: 4, type: PostType.shared, parentPostId: 1, sharedFromPostId: 2 });
  const state = configure([postA, postB, postC]);

  const createdC = await createShare({ sourcePostId: 2, userId: 5, groupId: null });
  assert.equal(createdC.parentPostId, 1);
  assert.equal(createdC.sharedFromPostId, 2);
  assert.equal(state.counters.findUniqueCalls, 1);
  assert.equal(state.counters.accessDataCalls, 0);

  const createdD = await createShare({ sourcePostId: 3, userId: 6, groupId: null });
  assert.equal(createdD.parentPostId, 1);
  assert.equal(createdD.sharedFromPostId, 3);
  assert.equal(state.counters.findUniqueCalls, 2);
  assert.equal(state.counters.accessDataCalls, 0);

  assert.equal(state.incrementCalls.length, 2);
  assert.deepEqual(state.incrementCalls[0], {
    where: { id: 1, deletedAt: null, status: PostStatus.approved },
    data: { shareCount: { increment: 1 } },
  });
  assert.deepEqual(state.incrementCalls[1], {
    where: { id: 1, deletedAt: null, status: PostStatus.approved },
    data: { shareCount: { increment: 1 } },
  });
  assert.equal(state.shareCounts.get(1), 2);
  assert.equal(state.shareCounts.get(2), 0);
  assert.equal(state.shareCounts.get(3), 0);
});

test("7-9. rejects missing, soft-deleted, pending, and rejected sources (and compromised roots)", async () => {
  configure([]);
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  configure([post(1, { deletedAt: new Date() })]);
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  for (const status of [PostStatus.pending, PostStatus.rejected]) {
    configure([post(1, { status })]);
    await assert.rejects(
      createShare({ sourcePostId: 1, userId: 9, groupId: null }),
      (err) => err instanceof AppError && err.statusCode === 403 && /approved/i.test(err.message),
    );
  }

  configure([
    post(1, { deletedAt: new Date() }),
    post(2, { userId: 3, type: PostType.shared, parentPostId: 1, sharedFromPostId: null }),
  ]);
  await assert.rejects(
    createShare({ sourcePostId: 2, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  configure([
    post(1, { status: PostStatus.rejected }),
    post(2, { userId: 3, type: PostType.shared, parentPostId: 1, sharedFromPostId: null }),
  ]);
  await assert.rejects(
    createShare({ sourcePostId: 2, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

test("10. rejects when current user cannot view the source post via canViewPost", async () => {
  configure([post(1, { userId: 2, author: { profile: { isPrivate: true } } })], {
    canView: false,
  });
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /not allowed to view/i.test(err.message),
  );

  configure([post(1, { userId: 2, groupId: 20, group: { isPrivate: true } })], {
    memberByGroup: { 20: null },
  });
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /not allowed to view/i.test(err.message),
  );
});

test("11. rejects sharing from private profiles or Only-Me posts even when viewable by author or accepted friend", async () => {
  configure([post(1, { userId: 2, author: { profile: { isPrivate: true } } })], {
    canView: true,
  });
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /private profiles or groups/i.test(err.message),
  );

  configure([post(1, { userId: 2, isPrivate: true })], { canView: true });
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /not allowed to view/i.test(err.message),
  );
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 2, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /private profiles or groups/i.test(err.message),
  );

  configure([
    post(1, { userId: 2, author: { profile: { isPrivate: true } } }),
    post(2, { userId: 3, type: PostType.shared, parentPostId: 1, sharedFromPostId: null }),
  ], { canView: true });
  await assert.rejects(
    createShare({ sourcePostId: 2, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /private profiles or groups/i.test(err.message),
  );
});

test("12. rejects sharing from private groups even when user is an active group member", async () => {
  configure([post(1, { userId: 2, groupId: 20, group: { isPrivate: true } })], {
    memberByGroup: { 20: { role: GroupRole.member } },
  });
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /private profiles or groups/i.test(err.message),
  );

  configure([
    post(1, { userId: 2 }),
    post(2, { userId: 3, type: PostType.shared, parentPostId: 1, sharedFromPostId: null, groupId: 20, group: { isPrivate: true } }),
  ], {
    memberByGroup: { 20: { role: GroupRole.member } },
  });
  await assert.rejects(
    createShare({ sourcePostId: 2, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /private profiles or groups/i.test(err.message),
  );
});

test("13. rejects invalid destination group permissions and missing destination group", async () => {
  configure([post(1)], {
    member: null,
    group: { id: 10, isPrivate: true, canAnyOneWritePost: true },
  });
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: 10 }),
    (err) => err instanceof AppError && err.statusCode === 403 && /not allowed to post/i.test(err.message),
  );

  configure([post(1)], {
    member: null,
    group: { id: 10, isPrivate: false, canAnyOneWritePost: false },
  });
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: 10 }),
    (err) => err instanceof AppError && err.statusCode === 403 && /not allowed to post/i.test(err.message),
  );

  configure([post(1)], { member: null, group: null });
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: 999 }),
    (err) => err instanceof AppError && err.statusCode === 404 && /Group not found/i.test(err.message),
  );
});

test("rejects broken and circular share chains across parentPostId and sharedFromPostId", async () => {
  const brokenCases = [
    [post(2, { type: PostType.shared, parentPostId: null })],
    [post(2, { type: PostType.shared, parentPostId: 999 })],
    [post(1, { type: PostType.normal, parentPostId: 99 })],
    [post(1, { type: PostType.normal, sharedFromPostId: 99 })],
    [post(2, { type: PostType.shared, parentPostId: 2 })],
    [
      post(2, { type: PostType.shared, parentPostId: 3 }),
      post(3, { type: PostType.shared, parentPostId: 2 }),
    ],
    [
      post(1),
      post(2, { type: PostType.shared, parentPostId: 1, sharedFromPostId: 2 }),
    ],
    [
      post(1),
      post(2, { type: PostType.shared, parentPostId: 1, sharedFromPostId: 3 }),
      post(3, { type: PostType.shared, parentPostId: 1, sharedFromPostId: 2 }),
    ],
    [
      post(1),
      post(2, { type: PostType.shared, parentPostId: 1, sharedFromPostId: 1 }),
    ],
    [
      post(1),
      post(2, { type: PostType.shared, parentPostId: 1, sharedFromPostId: 999 }),
    ],
    [
      post(1),
      post(10),
      post(11, { type: PostType.shared, parentPostId: 10, sharedFromPostId: null }),
      post(2, { type: PostType.shared, parentPostId: 1, sharedFromPostId: 11 }),
    ],
  ];

  for (const posts of brokenCases) {
    configure(posts);
    const sourceId = posts.find((item) => item.id === 2)?.id ?? posts[0].id;
    await assert.rejects(
      createShare({ sourcePostId: sourceId, userId: 9, groupId: null }),
      (err) => err instanceof AppError && err.statusCode === 400 && /broken/i.test(err.message),
    );
  }
});

test("14. transaction failure rolls back and leaves no created share or incremented counter", async () => {
  const committedShares = [];
  let committedRootShareCount = 0;

  prisma.$transaction = async (work) => {
    const stagedShares = [];
    let stagedCount = committedRootShareCount;
    const tx = {
      post: {
        findFirst: async ({ where }) => ({ id: where.id }),
        updateMany: async ({ data }) => {
          stagedCount += data.shareCount?.increment ?? 0;
          return { count: 1 };
        },
        create: async () => {
          throw new Error("insert failed");
        },
      },
    };
    const result = await work(tx);
    committedShares.push(...stagedShares);
    committedRootShareCount = stagedCount;
    return result;
  };

  await assert.rejects(
    new PostRepository().createShareAndIncrementRoot({
      userId: 9,
      groupId: null,
      status: PostStatus.approved,
      parentPostId: 1,
      sharedFromPostId: null,
    }),
    /insert failed/,
  );
  assert.equal(committedShares.length, 0);
  assert.equal(committedRootShareCount, 0);

  let createCalled = false;
  prisma.$transaction = async (work) =>
    work({
      post: {
        findFirst: async ({ where }) => ({ id: where.id }),
        updateMany: async () => {
          throw new Error("counter update failed");
        },
        create: async () => {
          createCalled = true;
        },
      },
    });

  await assert.rejects(
    new PostRepository().createShareAndIncrementRoot({
      userId: 9,
      groupId: null,
      status: PostStatus.approved,
      parentPostId: 1,
      sharedFromPostId: null,
    }),
    /counter update failed/,
  );
  assert.equal(createCalled, false);
});

test("createShareAndIncrementRoot guards against concurrent root/source deletion or status change", async () => {
  let createCalled = false;
  prisma.$transaction = async (work) =>
    work({
      post: {
        findFirst: async () => ({ id: 2 }),
        updateMany: async () => ({ count: 0 }),
        create: async () => {
          createCalled = true;
        },
      },
    });

  const missingRootResult = await new PostRepository().createShareAndIncrementRoot({
    userId: 9,
    groupId: null,
    status: PostStatus.approved,
    parentPostId: 1,
    sharedFromPostId: 2,
  });
  assert.equal(missingRootResult, null);
  assert.equal(createCalled, false);

  let updateManyCalled = false;
  prisma.$transaction = async (work) =>
    work({
      post: {
        findFirst: async () => null,
        updateMany: async () => {
          updateManyCalled = true;
          return { count: 1 };
        },
        create: async () => {
          createCalled = true;
        },
      },
    });

  const missingSourceResult = await new PostRepository().createShareAndIncrementRoot({
    userId: 9,
    groupId: null,
    status: PostStatus.approved,
    parentPostId: 1,
    sharedFromPostId: 2,
  });
  assert.equal(missingSourceResult, null);
  assert.equal(updateManyCalled, false);
  assert.equal(createCalled, false);

  const root = post(1);
  configure([root]);
  PostRepository.prototype.createShareAndIncrementRoot = async () => null;
  await assert.rejects(
    createShare({ sourcePostId: 1, userId: 9, groupId: null }),
    (err) => err instanceof AppError && err.statusCode === 403 && /unavailable share chain/i.test(err.message),
  );
});

test("softDelete decrements parent shareCount once for approved shares only and skips pending/rejected/normal posts", async () => {
  const root = post(1);
  const approvedShare = post(10, { userId: 9, type: PostType.shared, status: PostStatus.approved, parentPostId: 1 });
  const pendingShare = post(11, { userId: 9, type: PostType.shared, status: PostStatus.pending, parentPostId: 1 });
  const rejectedShare = post(12, { userId: 9, type: PostType.shared, status: PostStatus.rejected, parentPostId: 1 });
  const normalPost = post(13, { userId: 9, type: PostType.normal, status: PostStatus.approved, parentPostId: null });
  const state = configure([root, approvedShare, pendingShare, rejectedShare, normalPost], {
    initialShareCounts: { 1: 1 },
  });

  // Deleting pending, rejected, and normal posts must not decrement shareCount
  await softDeletePostService(11, 9);
  await softDeletePostService(12, 9);
  await softDeletePostService(13, 9);
  assert.equal(state.shareCounts.get(1), 1);

  // Deleting approved share decrements shareCount by 1
  await softDeletePostService(10, 9);
  assert.equal(state.shareCounts.get(1), 0);

  // Concurrent double delete: repository returns null and service throws 404 without decrementing again
  const duplicateDelete = await new PostRepository().softDelete(10);
  assert.equal(duplicateDelete, null);
  assert.equal(state.shareCounts.get(1), 0);

  // When shareCount is already 0, decrement guard (gte: 1) prevents going negative
  const extraApprovedShare = post(14, { userId: 9, type: PostType.shared, status: PostStatus.approved, parentPostId: 1 });
  const clampedState = configure([root, extraApprovedShare], {
    initialShareCounts: { 1: 0 },
  });
  await softDeletePostService(14, 9);
  assert.equal(clampedState.shareCounts.get(1), 0);
});

test("validation, controller, and route enforce DTO rules and authentication", async () => {
  assert.deepEqual(createShareSchema.parse(undefined), {});
  assert.deepEqual(createShareSchema.parse({ groupId: null, commentOnPost: "  hi  " }), {
    groupId: null,
    commentOnPost: "hi",
  });
  assert.deepEqual(createShareSchema.parse({ commentOnPost: null }), { commentOnPost: null });
  assert.throws(() => createShareSchema.parse({ groupId: 0 }));
  assert.throws(() => createShareSchema.parse({ groupId: -5 }));
  assert.throws(() => createShareSchema.parse({ parentPostId: 1 }));
  assert.throws(() => createShareSchema.parse({ content: "copied" }));

  const invokeController = (req) =>
    new Promise((resolve, reject) => {
      const res = {
        statusCode: 0,
        body: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(payload) {
          this.body = payload;
          resolve(this);
          return this;
        },
      };
      createShareController(req, res, (err) => {
        if (err) reject(err);
      });
    });

  for (const invalidParam of ["abc", "0", "-1"]) {
    const res = await invokeController({ params: { sourcePostId: invalidParam }, body: {}, user: { id: 9 } });
    assert.equal(res.statusCode, 400);
  }

  configure([post(1)]);
  const res = await invokeController({ params: { sourcePostId: "1" }, body: undefined, user: { id: 9 } });
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.parentPostId, 1);
  assert.equal(res.body.data.sharedFromPostId, null);

  const shareLayer = postRouter.stack.find(
    (layer) => layer.route?.path === "/:sourcePostId/share" && layer.route.methods.post,
  );
  assert.ok(shareLayer);
  assert.ok(postRouter.stack.some((layer) => layer.name === "authenticate"));

  const patchLayers = postRouter.stack.filter(
    (layer) => layer.route?.path === "/:postId" && layer.route.methods.patch,
  );
  assert.equal(patchLayers.length, 1);
});

test("shared post updates allow only commentOnPost, normal posts reject commentOnPost, and deleted posts return 404", async () => {
  let updatedCommentCall = null;
  PostRepository.prototype.postDetailsById = async ({ postId }) => {
    if (postId === 10) {
      return { id: 10, userId: 9, type: PostType.shared, deletedAt: null, images: [], group: null };
    }
    if (postId === 11) {
      return { id: 11, userId: 9, type: PostType.normal, deletedAt: null, images: [], group: null };
    }
    if (postId === 12) {
      return { id: 12, userId: 9, type: PostType.normal, deletedAt: new Date(), images: [], group: null };
    }
    return null;
  };
  PostRepository.prototype.updateShareComment = async (postId, commentOnPost) => {
    updatedCommentCall = { postId, commentOnPost };
    return { id: postId, commentOnPost };
  };

  const updated = await updatePostService(10, { commentOnPost: "Updated thoughts" }, 9);
  assert.deepEqual(updatedCommentCall, { postId: 10, commentOnPost: "Updated thoughts" });
  assert.equal(updated.commentOnPost, "Updated thoughts");

  const cleared = await updatePostService(10, { commentOnPost: null }, 9);
  assert.deepEqual(updatedCommentCall, { postId: 10, commentOnPost: null });
  assert.equal(cleared.commentOnPost, null);

  await assert.rejects(
    updatePostService(10, { content: "Not allowed", commentOnPost: "hi" }, 9),
    (err) => err instanceof AppError && err.statusCode === 400 && /only update commentOnPost/i.test(err.message),
  );
  await assert.rejects(
    updatePostService(10, { imageIds: [1] }, 9),
    (err) => err instanceof AppError && err.statusCode === 400 && /only update commentOnPost/i.test(err.message),
  );
  await assert.rejects(
    updatePostService(11, { commentOnPost: "Wrong type" }, 9),
    (err) => err instanceof AppError && err.statusCode === 400 && /Normal posts cannot update commentOnPost/i.test(err.message),
  );
  await assert.rejects(
    updatePostService(12, { content: "Deleted" }, 9),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
});

test("feed and postDetailsById include sharedFromPost details", async () => {
  let feedArgs;
  let detailsArgs;
  prisma.post.findMany = async (args) => {
    feedArgs = args;
    return [];
  };
  prisma.post.findUnique = async (args) => {
    detailsArgs = args;
    return null;
  };

  const repo = new PostRepository();
  await repo.feed({ currentUserId: 1, myGroupIds: [], myFriendIds: [], limit: 10 });
  await repo.postDetailsById({ postId: 1 });

  assert.ok(feedArgs.include.sharedFromPost.select.author);
  assert.ok(feedArgs.include.sharedFromPost.select.group);
  assert.equal(feedArgs.include.sharedFromPost.select.commentOnPost, true);

  assert.ok(detailsArgs.include.sharedFromPost.select.author);
  assert.ok(detailsArgs.include.sharedFromPost.select.group);
  assert.equal(detailsArgs.include.sharedFromPost.select.commentOnPost, true);
});
