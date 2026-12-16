require("ts-node").register({ files: true });

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");

const defaultCounts = () => ({
  loveCount: 0,
  hahaCount: 0,
  eggCount: 0,
  wowCount: 0,
  sadCount: 0,
  angryCount: 0,
});

const defaultReactMethods = {
  findUnique: async () => null,
  findFirst: async () => null,
  findMany: async () => [],
  create: async (args) => ({
    id: 1,
    postId: args.data.postId,
    userId: args.data.userId,
    reactType: args.data.reactType,
  }),
  updateMany: async () => ({ count: 0 }),
  deleteMany: async () => ({ count: 0 }),
};

const defaultPostMethods = {
  findUnique: async () => ({
    deletedAt: null,
    status: "approved",
    ...defaultCounts(),
  }),
  findMany: async () => [],
  update: async () => defaultCounts(),
  updateMany: async () => ({ count: 1 }),
};

const prisma = {
  react: { ...defaultReactMethods },
  post: { ...defaultPostMethods },
  friends: { findFirst: async () => null, findMany: async () => [] },
  membersOfGroup: { findFirst: async () => null, findMany: async () => [] },
  $transaction: async (callback) => callback(prisma),
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const PostRepositoryModule = require("../src/Repositories/post.repository");
const PostRepository = PostRepositoryModule.default;
const { PostStatus } = PostRepositoryModule;
const ReactRepositoryModule = require("../src/Repositories/react.repository");
const ReactRepository = ReactRepositoryModule.default;
const { reactUserInclude, postReactCountsSelect } = ReactRepositoryModule;
const ReactTypeModule = require("../src/enums/react-type");
const ReactType = ReactTypeModule.default;
const { reactCountFieldMap } = ReactTypeModule;
const GroupRepository = require("../src/Repositories/group.repository").default;
const FriendRepository = require("../src/Repositories/friends.repository").default;
const AppError = require("../src/utils/app-error").default;

const { toggleReactSchema } = require("../src/apis/posts/reacts/toggle-react/validation");
const toggleReactService =
  require("../src/apis/posts/reacts/toggle-react/service").default;
const toggleReactController =
  require("../src/apis/posts/reacts/toggle-react/controller").default;
const listReactsService =
  require("../src/apis/posts/reacts/list-reacts/service").default;
const listReactsController =
  require("../src/apis/posts/reacts/list-reacts/controller").default;
const removeReactService =
  require("../src/apis/posts/reacts/remove-react/service").default;
const removeReactController =
  require("../src/apis/posts/reacts/remove-react/controller").default;
const postRouter = require("../src/apis/posts/post.route").default;

const originalPostProto = {
  findPostAccessData: PostRepository.prototype.findPostAccessData,
};
const originalGroupProto = {
  getMember: GroupRepository.prototype.getMember,
};
const originalFriendProto = {
  areAcceptedFriends: FriendRepository.prototype.areAcceptedFriends,
};
const originalReactProto = {
  toggleReact: ReactRepository.prototype.toggleReact,
  removeReact: ReactRepository.prototype.removeReact,
  listByPost: ReactRepository.prototype.listByPost,
};

afterEach(() => {
  Object.assign(PostRepository.prototype, originalPostProto);
  Object.assign(GroupRepository.prototype, originalGroupProto);
  Object.assign(FriendRepository.prototype, originalFriendProto);
  Object.assign(ReactRepository.prototype, originalReactProto);
  prisma.react = { ...defaultReactMethods };
  prisma.post = { ...defaultPostMethods };
  prisma.$transaction = async (callback) => callback(prisma);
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

const makeAccessPost = (id, overrides = {}) => ({
  id,
  userId: 20,
  isPrivate: false,
  deletedAt: null,
  status: PostStatus.approved,
  author: {
    id: overrides.userId ?? 20,
    profile: { isPrivate: false },
  },
  group: null,
  parentPostId: null,
  ...overrides,
});

const assertSafeAuthorSelect = (userSelect) => {
  assert.ok(userSelect && typeof userSelect === "object");
  assert.equal(userSelect.password, undefined);
  assert.equal(userSelect.email, undefined);
  assert.equal(userSelect.role, undefined);
  assert.equal(userSelect.id, true);
  assert.equal(userSelect.name, true);
  assert.equal(userSelect.username, true);
  assert.equal(userSelect.publicId, true);
};

// =========================================================================
// Enum, Projection, Validation & Routing
// =========================================================================

test("ReactType and reactCountFieldMap cover all 6 Post counter columns", () => {
  assert.deepEqual(Object.values(ReactType), [
    "love",
    "haha",
    "egg",
    "wow",
    "sad",
    "angry",
  ]);
  assert.deepEqual(reactCountFieldMap, {
    love: "loveCount",
    haha: "hahaCount",
    egg: "eggCount",
    wow: "wowCount",
    sad: "sadCount",
    angry: "angryCount",
  });
  assert.deepEqual(Object.keys(postReactCountsSelect), [
    "loveCount",
    "hahaCount",
    "eggCount",
    "wowCount",
    "sadCount",
    "angryCount",
  ]);
  assertSafeAuthorSelect(reactUserInclude.user.select);
});

test("postRouter registers POST and GET /:postId/reacts before /:postId", () => {
  const routes = postRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
    }));

  const postReactIdx = routes.findIndex(
    (r) => r.path === "/:postId/reacts" && r.methods.includes("post"),
  );
  const getReactIdx = routes.findIndex(
    (r) => r.path === "/:postId/reacts" && r.methods.includes("get"),
  );
  const deleteReactIdx = routes.findIndex(
    (r) => r.path === "/:postId/reacts" && r.methods.includes("delete"),
  );
  const singlePostIdx = routes.findIndex(
    (r) => r.path === "/:postId" && r.methods.includes("get"),
  );

  assert.notEqual(postReactIdx, -1);
  assert.notEqual(getReactIdx, -1);
  assert.notEqual(deleteReactIdx, -1);
  assert.ok(getReactIdx < singlePostIdx);
  assert.ok(deleteReactIdx < singlePostIdx);
});

test("toggleReactSchema validates reactType and rejects undefined, invalid, or unknown fields", () => {
  assert.deepEqual(toggleReactSchema.parse({ reactType: "egg" }), {
    reactType: "egg",
  });
  assert.throws(() => toggleReactSchema.parse(undefined));
  assert.throws(() => toggleReactSchema.parse({ reactType: "like" }));
  assert.throws(() =>
    toggleReactSchema.parse({ reactType: "love", extra: true }),
  );
});

// =========================================================================
// Toggle React (Add / Remove / Switch / Races / Permissions)
// =========================================================================

test("toggleReact: adds new reaction (201) and increments matching Post counter", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  let postUpdateArgs = null;
  prisma.react.findUnique = async () => null;
  prisma.post.updateMany = async (args) => {
    postUpdateArgs = args;
    return { count: 1 };
  };
  prisma.react.create = async (args) => ({
    id: 50,
    postId: args.data.postId,
    userId: args.data.userId,
    reactType: args.data.reactType,
  });
  prisma.post.findUnique = async () => ({
    ...defaultCounts(),
    eggCount: 1,
  });

  const res = await runController(toggleReactController, {
    user: { id: 1 },
    params: { postId: "10" },
    body: { reactType: ReactType.egg },
  });

  assert.equal(res.statusCode, 201);
  assert.equal(res.jsonCalls[0].data.action, "added");
  assert.equal(res.jsonCalls[0].data.react.reactType, "egg");
  assert.equal(res.jsonCalls[0].data.counts.eggCount, 1);
  assert.deepEqual(postUpdateArgs, {
    where: { id: 10, deletedAt: null, status: PostStatus.approved },
    data: { eggCount: { increment: 1 } },
  });
});

test("toggleReact: removes identical existing reaction (200) using guarded deleteMany and gt:0 decrement", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  let deleteWhere = null;
  let decrementArgs = null;
  prisma.react.findUnique = async () => ({
    id: 50,
    postId: 10,
    userId: 1,
    reactType: "love",
  });
  prisma.react.deleteMany = async (args) => {
    deleteWhere = args.where;
    return { count: 1 };
  };
  prisma.post.findUnique = async () => ({
    deletedAt: null,
    status: PostStatus.approved,
    ...defaultCounts(),
  });
  prisma.post.updateMany = async (args) => {
    decrementArgs = args;
    return { count: 1 };
  };

  const res = await runController(toggleReactController, {
    user: { id: 1 },
    params: { postId: "10" },
    body: { reactType: ReactType.love },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.action, "removed");
  assert.equal(res.jsonCalls[0].data.react, null);
  assert.deepEqual(deleteWhere, {
    id: 50,
    postId: 10,
    userId: 1,
    reactType: "love",
  });
  assert.deepEqual(decrementArgs, {
    where: { id: 10, loveCount: { gt: 0 } },
    data: { loveCount: { decrement: 1 } },
  });
});

test("toggleReact: switches reaction type (200), decrementing old counter and incrementing new counter", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  let updateWhere = null;
  let updateData = null;
  let decrementArgs = null;
  let incrementArgs = null;

  prisma.react.findUnique = async ({ where }) => {
    if (where.postId_userId) {
      return { id: 50, postId: 10, userId: 1, reactType: "love" };
    }
    return { id: 50, postId: 10, userId: 1, reactType: "wow" };
  };
  prisma.react.updateMany = async (args) => {
    updateWhere = args.where;
    updateData = args.data;
    return { count: 1 };
  };
  prisma.post.findUnique = async () => ({
    deletedAt: null,
    status: PostStatus.approved,
    ...defaultCounts(),
    wowCount: 1,
  });
  prisma.post.updateMany = async (args) => {
    decrementArgs = args;
    return { count: 1 };
  };
  prisma.post.update = async (args) => {
    incrementArgs = args;
    return defaultCounts();
  };

  const res = await runController(toggleReactController, {
    user: { id: 1 },
    params: { postId: "10" },
    body: { reactType: ReactType.wow },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.action, "updated");
  assert.equal(res.jsonCalls[0].data.react.reactType, "wow");
  assert.deepEqual(updateWhere, {
    id: 50,
    postId: 10,
    userId: 1,
    reactType: "love",
  });
  assert.deepEqual(updateData, { reactType: "wow" });
  assert.deepEqual(decrementArgs, {
    where: { id: 10, loveCount: { gt: 0 } },
    data: { loveCount: { decrement: 1 } },
  });
  assert.deepEqual(incrementArgs, {
    where: { id: 10 },
    data: { wowCount: { increment: 1 } },
  });
});

test("toggleReact: retries once on concurrent P2002 race during insert", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  let attempt = 0;
  prisma.react.findUnique = async () => {
    attempt += 1;
    if (attempt === 1) return null;
    return { id: 50, postId: 10, userId: 1, reactType: "haha" };
  };
  prisma.react.create = async () => {
    const err = new Error("Unique constraint failed");
    err.code = "P2002";
    throw err;
  };
  prisma.react.deleteMany = async () => ({ count: 1 });
  prisma.post.updateMany = async () => ({ count: 1 });
  prisma.post.findUnique = async () => ({
    deletedAt: null,
    status: PostStatus.approved,
    ...defaultCounts(),
  });

  const result = await toggleReactService({
    currentUserId: 1,
    postId: 10,
    reactType: ReactType.haha,
  });

  assert.equal(attempt, 2);
  assert.equal(result.action, "removed");
});

test("toggleReact: throws 409 if concurrent row modification conflict persists on retry", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  prisma.react.findUnique = async () => ({
    id: 50,
    postId: 10,
    userId: 1,
    reactType: "sad",
  });
  prisma.react.deleteMany = async () => ({ count: 0 });

  await assert.rejects(
    () =>
      toggleReactService({
        currentUserId: 1,
        postId: 10,
        reactType: ReactType.sad,
      }),
    (err) => err instanceof AppError && err.statusCode === 409,
  );
});

test("toggleReact: allows non-member on approved public group post and enforces visibility/status guards", async () => {
  // Public group non-member allowed
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { group: { id: 4, isPrivate: false } });
  GroupRepository.prototype.getMember = async () => null;
  prisma.react.findUnique = async () => null;
  prisma.post.updateMany = async () => ({ count: 1 });
  prisma.react.create = async (args) => ({
    id: 1,
    postId: args.data.postId,
    userId: args.data.userId,
    reactType: args.data.reactType,
  });

  const ok = await toggleReactService({
    currentUserId: 99,
    postId: 10,
    reactType: ReactType.angry,
  });
  assert.equal(ok.action, "added");

  // Pending post rejected
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { status: PostStatus.pending });
  await assert.rejects(
    () =>
      toggleReactService({
        currentUserId: 20,
        postId: 10,
        reactType: ReactType.love,
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  // Deleted post rejected
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { deletedAt: new Date() });
  await assert.rejects(
    () =>
      toggleReactService({
        currentUserId: 1,
        postId: 10,
        reactType: ReactType.love,
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  // Private profile non-friend rejected
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { author: { id: 20, profile: { isPrivate: true } } });
  FriendRepository.prototype.areAcceptedFriends = async () => false;
  await assert.rejects(
    () =>
      toggleReactService({
        currentUserId: 1,
        postId: 10,
        reactType: ReactType.love,
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  // Controller invalid postId
  const badRes = await runController(toggleReactController, {
    user: { id: 1 },
    params: { postId: "abc" },
    body: { reactType: ReactType.love },
  });
  assert.equal(badRes.statusCode, 400);
});

// =========================================================================
// List Reacts
// =========================================================================

test("listReacts: returns reactions ordered id desc with optional reactType filter, counts, myReaction, and pagination", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  const rows = [
    {
      id: 1,
      postId: 10,
      userId: 2,
      reactType: "love",
      user: { id: 2, name: "U2", username: "u2", publicId: "p2", image: null },
    },
    {
      id: 2,
      postId: 10,
      userId: 3,
      reactType: "egg",
      user: { id: 3, name: "U3", username: "u3", publicId: "p3", image: null },
    },
    {
      id: 3,
      postId: 10,
      userId: 1,
      reactType: "egg",
      user: { id: 1, name: "U1", username: "u1", publicId: "p1", image: null },
    },
    {
      id: 4,
      postId: 10,
      userId: 4,
      reactType: "egg",
      user: { id: 4, name: "U4", username: "u4", publicId: "p4", image: null },
    },
  ];

  const matches = (row, where) => {
    if (where.postId !== undefined && row.postId !== where.postId) return false;
    if (where.reactType !== undefined && row.reactType !== where.reactType)
      return false;
    if (where.id !== undefined) {
      if (typeof where.id === "number" && row.id !== where.id) return false;
      if (typeof where.id === "object" && where.id.lt !== undefined) {
        if (!(row.id < where.id.lt)) return false;
      }
    }
    return true;
  };

  prisma.react.findFirst = async ({ where }) =>
    rows.find((r) => matches(r, where)) ?? null;
  prisma.react.findMany = async ({ where, take }) =>
    rows
      .filter((r) => matches(r, where))
      .sort((a, b) => b.id - a.id)
      .slice(0, take);
  prisma.react.findUnique = async () => ({ id: 3, reactType: "egg" });
  prisma.post.findUnique = async () => ({
    loveCount: 1,
    hahaCount: 0,
    eggCount: 3,
    wowCount: 0,
    sadCount: 0,
    angryCount: 0,
  });

  const page1 = await listReactsService({
    currentUserId: 1,
    postId: 10,
    reactType: ReactType.egg,
    limit: 2,
  });
  assert.deepEqual(
    page1.reacts.map((r) => r.id),
    [4, 3],
  );
  assert.equal(page1.hasMore, true);
  assert.equal(page1.nextCursor, 3);
  assert.deepEqual(page1.myReaction, { id: 3, reactType: "egg" });
  assert.equal(page1.counts.eggCount, 3);

  const page2 = await listReactsService({
    currentUserId: 1,
    postId: 10,
    reactType: ReactType.egg,
    limit: 2,
    cursor: page1.nextCursor,
  });
  assert.deepEqual(
    page2.reacts.map((r) => r.id),
    [2],
  );
  assert.equal(page2.hasMore, false);
  assert.equal(page2.nextCursor, null);
});

test("listReacts: rejects invalid cursor (400), enforces canViewPost (403), and validates query params", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  prisma.react.findFirst = async () => null;

  await assert.rejects(
    () =>
      listReactsService({
        currentUserId: 1,
        postId: 10,
        limit: 10,
        cursor: 999,
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  const badType = await runController(listReactsController, {
    user: { id: 1 },
    params: { postId: "10" },
    query: { reactType: "like" },
  });
  assert.equal(badType.statusCode, 400);

  const badLimit = await runController(listReactsController, {
    user: { id: 1 },
    params: { postId: "10" },
    query: { limit: "0" },
  });
  assert.equal(badLimit.statusCode, 400);

  const badCursor = await runController(listReactsController, {
    user: { id: 1 },
    params: { postId: "10" },
    query: { cursor: "abc" },
  });
  assert.equal(badCursor.statusCode, 400);

  const zeroCursor = await runController(listReactsController, {
    user: { id: 1 },
    params: { postId: "10" },
    query: { cursor: "0" },
  });
  assert.equal(zeroCursor.statusCode, 400);

  prisma.react.findMany = async () => [];
  prisma.react.findUnique = async () => null;
  prisma.post.findUnique = async () => defaultCounts();
  const emptyParamsRes = await runController(listReactsController, {
    user: { id: 1 },
    params: { postId: "10" },
    query: { reactType: "", limit: "", cursor: "" },
  });
  assert.equal(emptyParamsRes.statusCode, 200);

  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { isPrivate: true });
  await assert.rejects(
    () =>
      listReactsService({
        currentUserId: 1,
        postId: 10,
        limit: 10,
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

// =========================================================================
// Remove React (DELETE /:postId/reacts)
// =========================================================================

test("removeReact: removes existing reaction (200) using guarded deleteMany and gt:0 decrement", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  let deleteWhere = null;
  let decrementArgs = null;
  prisma.react.findUnique = async () => ({
    id: 50,
    postId: 10,
    userId: 1,
    reactType: "egg",
  });
  prisma.react.deleteMany = async (args) => {
    deleteWhere = args.where;
    return { count: 1 };
  };
  prisma.post.findUnique = async () => ({
    deletedAt: null,
    status: PostStatus.approved,
    ...defaultCounts(),
  });
  prisma.post.updateMany = async (args) => {
    decrementArgs = args;
    return { count: 1 };
  };

  const res = await runController(removeReactController, {
    user: { id: 1 },
    params: { postId: "10" },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.removed, true);
  assert.deepEqual(deleteWhere, {
    id: 50,
    postId: 10,
    userId: 1,
    reactType: "egg",
  });
  assert.deepEqual(decrementArgs, {
    where: { id: 10, eggCount: { gt: 0 } },
    data: { eggCount: { decrement: 1 } },
  });
});

test("removeReact: is idempotent (200, removed: false) when no reaction exists", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  let postUpdated = false;
  prisma.react.findUnique = async () => null;
  prisma.post.findUnique = async () => ({
    deletedAt: null,
    status: PostStatus.approved,
    ...defaultCounts(),
  });
  prisma.post.updateMany = async () => {
    postUpdated = true;
    return { count: 1 };
  };

  const res = await runController(removeReactController, {
    user: { id: 1 },
    params: { postId: "10" },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.removed, false);
  assert.equal(postUpdated, false);
});

test("removeReact: enforces 404/403/400 guards and throws 409 on persistent concurrent conflict", async () => {
  const badRes = await runController(removeReactController, {
    user: { id: 1 },
    params: { postId: "0" },
  });
  assert.equal(badRes.statusCode, 400);

  PostRepository.prototype.findPostAccessData = async () => null;
  await assert.rejects(
    () => removeReactService({ currentUserId: 1, postId: 10 }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { status: PostStatus.pending });
  await assert.rejects(
    () => removeReactService({ currentUserId: 20, postId: 10 }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { isPrivate: true });
  await assert.rejects(
    () => removeReactService({ currentUserId: 1, postId: 10 }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  prisma.react.findUnique = async () => ({
    id: 50,
    postId: 10,
    userId: 1,
    reactType: "love",
  });
  prisma.react.deleteMany = async () => ({ count: 0 });

  await assert.rejects(
    () => removeReactService({ currentUserId: 1, postId: 10 }),
    (err) => err instanceof AppError && err.statusCode === 409,
  );
});
