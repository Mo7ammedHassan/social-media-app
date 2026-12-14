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
    postId: null,
    commentId: args.data.commentId,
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
  }),
  findMany: async () => [],
  update: async () => defaultCounts(),
  updateMany: async () => ({ count: 1 }),
};

const defaultCommentMethods = {
  findUnique: async () => ({
    id: 7,
    postId: 10,
    parentCommentId: null,
    userId: 2,
    content: "Comment",
    imageId: null,
    image: null,
    ...defaultCounts(),
  }),
  findFirst: async () => ({ id: 7 }),
  update: async () => defaultCounts(),
  updateMany: async () => ({ count: 1 }),
};

const prisma = {
  react: { ...defaultReactMethods },
  post: { ...defaultPostMethods },
  comment: { ...defaultCommentMethods },
  friends: { findFirst: async () => null, findMany: async () => [] },
  membersOfGroup: { findFirst: async () => null, findMany: async () => [] },
  $transaction: async (callback) => callback(prisma),
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const PostRepositoryModule = require("../src/Repositories/post.repository");
const PostRepository = PostRepositoryModule.default;
const { PostStatus } = PostRepositoryModule;
const CommentRepository =
  require("../src/Repositories/comment.repository").default;
const ReactRepositoryModule = require("../src/Repositories/react.repository");
const ReactRepository = ReactRepositoryModule.default;
const { reactCountsSelect } = ReactRepositoryModule;
const ReactType = require("../src/enums/react-type").default;
const GroupRepository = require("../src/Repositories/group.repository").default;
const FriendRepository = require("../src/Repositories/friends.repository").default;
const AppError = require("../src/utils/app-error").default;

const toggleCommentReactService =
  require("../src/apis/posts/comments/reacts/toggle-react/service").default;
const toggleCommentReactController =
  require("../src/apis/posts/comments/reacts/toggle-react/controller").default;
const listCommentReactsService =
  require("../src/apis/posts/comments/reacts/list-reacts/service").default;
const listCommentReactsController =
  require("../src/apis/posts/comments/reacts/list-reacts/controller").default;
const removeCommentReactService =
  require("../src/apis/posts/comments/reacts/remove-react/service").default;
const removeCommentReactController =
  require("../src/apis/posts/comments/reacts/remove-react/controller").default;
const postRouter = require("../src/apis/posts/post.route").default;

const originalPostProto = {
  findPostAccessData: PostRepository.prototype.findPostAccessData,
};
const originalCommentProto = {
  findByIdWithImage: CommentRepository.prototype.findByIdWithImage,
};
const originalGroupProto = {
  getMember: GroupRepository.prototype.getMember,
};
const originalFriendProto = {
  areAcceptedFriends: FriendRepository.prototype.areAcceptedFriends,
};
const originalReactProto = {
  toggleCommentReact: ReactRepository.prototype.toggleCommentReact,
  removeCommentReact: ReactRepository.prototype.removeCommentReact,
  listByComment: ReactRepository.prototype.listByComment,
};

afterEach(() => {
  Object.assign(PostRepository.prototype, originalPostProto);
  Object.assign(CommentRepository.prototype, originalCommentProto);
  Object.assign(GroupRepository.prototype, originalGroupProto);
  Object.assign(FriendRepository.prototype, originalFriendProto);
  Object.assign(ReactRepository.prototype, originalReactProto);
  prisma.react = { ...defaultReactMethods };
  prisma.post = { ...defaultPostMethods };
  prisma.comment = { ...defaultCommentMethods };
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

const makeComment = (id, postId = 10, overrides = {}) => ({
  id,
  postId,
  parentCommentId: null,
  userId: 2,
  content: "Nice!",
  imageId: null,
  image: null,
  ...defaultCounts(),
  ...overrides,
});

// =========================================================================
// Projection & Routing
// =========================================================================

test("reactCountsSelect covers all 6 reaction counters", () => {
  assert.deepEqual(Object.keys(reactCountsSelect), [
    "loveCount",
    "hahaCount",
    "eggCount",
    "wowCount",
    "sadCount",
    "angryCount",
  ]);
});

test("postRouter registers POST, GET, DELETE /:postId/comments/:commentId/reacts before /:postId", () => {
  const routes = postRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
    }));

  const postIdx = routes.findIndex(
    (r) =>
      r.path === "/:postId/comments/:commentId/reacts" &&
      r.methods.includes("post"),
  );
  const getIdx = routes.findIndex(
    (r) =>
      r.path === "/:postId/comments/:commentId/reacts" &&
      r.methods.includes("get"),
  );
  const deleteIdx = routes.findIndex(
    (r) =>
      r.path === "/:postId/comments/:commentId/reacts" &&
      r.methods.includes("delete"),
  );
  const singlePostIdx = routes.findIndex(
    (r) => r.path === "/:postId" && r.methods.includes("get"),
  );

  assert.notEqual(postIdx, -1);
  assert.notEqual(getIdx, -1);
  assert.notEqual(deleteIdx, -1);
  assert.ok(postIdx < singlePostIdx);
  assert.ok(getIdx < singlePostIdx);
  assert.ok(deleteIdx < singlePostIdx);
});

// =========================================================================
// Toggle Comment React
// =========================================================================

test("toggleCommentReact: adds new reaction on comment/reply (201) and increments Comment counter", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  CommentRepository.prototype.findByIdWithImage = async () =>
    makeComment(15, 10, { parentCommentId: 7 });

  let commentUpdateArgs = null;
  let createdArgs = null;
  prisma.react.findUnique = async () => null;
  prisma.comment.updateMany = async (args) => {
    commentUpdateArgs = args;
    return { count: 1 };
  };
  prisma.react.create = async (args) => {
    createdArgs = args;
    return {
      id: 60,
      postId: null,
      commentId: args.data.commentId,
      userId: args.data.userId,
      reactType: args.data.reactType,
    };
  };
  prisma.comment.findUnique = async () => ({
    ...defaultCounts(),
    eggCount: 1,
  });

  const res = await runController(toggleCommentReactController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "15" },
    body: { reactType: ReactType.egg },
  });

  assert.equal(res.statusCode, 201);
  assert.equal(res.jsonCalls[0].data.action, "added");
  assert.equal(res.jsonCalls[0].data.react.commentId, 15);
  assert.equal(res.jsonCalls[0].data.counts.eggCount, 1);
  assert.deepEqual(commentUpdateArgs, {
    where: { id: 15, postId: 10 },
    data: { eggCount: { increment: 1 } },
  });
  assert.equal(createdArgs.data.postId, undefined);
  assert.equal(createdArgs.data.commentId, 15);
});

test("toggleCommentReact: removes identical reaction (200) using guarded deleteMany and gt:0 decrement", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  CommentRepository.prototype.findByIdWithImage = async () => makeComment(7, 10);

  let deleteWhere = null;
  let decrementArgs = null;
  prisma.react.findUnique = async () => ({
    id: 60,
    postId: null,
    commentId: 7,
    userId: 1,
    reactType: "love",
  });
  prisma.react.deleteMany = async (args) => {
    deleteWhere = args.where;
    return { count: 1 };
  };
  prisma.comment.updateMany = async (args) => {
    decrementArgs = args;
    return { count: 1 };
  };
  prisma.comment.findUnique = async () => defaultCounts();

  const res = await runController(toggleCommentReactController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    body: { reactType: ReactType.love },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.action, "removed");
  assert.equal(res.jsonCalls[0].data.react, null);
  assert.deepEqual(deleteWhere, {
    id: 60,
    commentId: 7,
    userId: 1,
    reactType: "love",
  });
  assert.deepEqual(decrementArgs, {
    where: { id: 7, postId: 10, loveCount: { gt: 0 } },
    data: { loveCount: { decrement: 1 } },
  });
});

test("toggleCommentReact: switches reaction type (200), decrementing old counter and incrementing new counter", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  CommentRepository.prototype.findByIdWithImage = async () => makeComment(7, 10);

  let updateWhere = null;
  let decrementArgs = null;
  let incrementArgs = null;

  prisma.react.findUnique = async ({ where }) => {
    if (where.commentId_userId) {
      return { id: 60, postId: null, commentId: 7, userId: 1, reactType: "love" };
    }
    return { id: 60, postId: null, commentId: 7, userId: 1, reactType: "haha" };
  };
  prisma.react.updateMany = async (args) => {
    updateWhere = args.where;
    return { count: 1 };
  };
  prisma.comment.updateMany = async (args) => {
    decrementArgs = args;
    return { count: 1 };
  };
  prisma.comment.update = async (args) => {
    incrementArgs = args;
    return defaultCounts();
  };
  prisma.comment.findUnique = async () => ({
    ...defaultCounts(),
    hahaCount: 1,
  });

  const res = await runController(toggleCommentReactController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    body: { reactType: ReactType.haha },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.action, "updated");
  assert.equal(res.jsonCalls[0].data.react.reactType, "haha");
  assert.deepEqual(updateWhere, {
    id: 60,
    commentId: 7,
    userId: 1,
    reactType: "love",
  });
  assert.deepEqual(decrementArgs, {
    where: { id: 7, postId: 10, loveCount: { gt: 0 } },
    data: { loveCount: { decrement: 1 } },
  });
  assert.deepEqual(incrementArgs, {
    where: { id: 7 },
    data: { hahaCount: { increment: 1 } },
  });
});

test("toggleCommentReact: retries once on concurrent P2002 race and throws 409 on persistent conflict", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  CommentRepository.prototype.findByIdWithImage = async () => makeComment(7, 10);

  let attempt = 0;
  prisma.react.findUnique = async () => {
    attempt += 1;
    if (attempt === 1) return null;
    return { id: 60, postId: null, commentId: 7, userId: 1, reactType: "wow" };
  };
  prisma.react.create = async () => {
    const err = new Error("Unique constraint failed");
    err.code = "P2002";
    throw err;
  };
  prisma.react.deleteMany = async () => ({ count: 1 });
  prisma.comment.findUnique = async () => defaultCounts();

  const retried = await toggleCommentReactService({
    currentUserId: 1,
    postId: 10,
    commentId: 7,
    reactType: ReactType.wow,
  });
  assert.equal(attempt, 2);
  assert.equal(retried.action, "removed");

  prisma.react.findUnique = async () => ({
    id: 60,
    postId: null,
    commentId: 7,
    userId: 1,
    reactType: "sad",
  });
  prisma.react.deleteMany = async () => ({ count: 0 });

  await assert.rejects(
    () =>
      toggleCommentReactService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
        reactType: ReactType.sad,
      }),
    (err) => err instanceof AppError && err.statusCode === 409,
  );
});

test("toggleCommentReact: enforces canViewPost before revealing missing/cross-post comment and handles concurrent comment deletion", async () => {
  // Private post -> 403 even if comment doesn't exist
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { isPrivate: true });
  CommentRepository.prototype.findByIdWithImage = async () => null;
  await assert.rejects(
    () =>
      toggleCommentReactService({
        currentUserId: 1,
        postId: 10,
        commentId: 999,
        reactType: ReactType.love,
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  // Cross-post comment -> 404
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  CommentRepository.prototype.findByIdWithImage = async () =>
    makeComment(7, 999);
  await assert.rejects(
    () =>
      toggleCommentReactService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
        reactType: ReactType.love,
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  // Public group non-member allowed
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { group: { id: 5, isPrivate: false } });
  CommentRepository.prototype.findByIdWithImage = async () => makeComment(7, 10);
  GroupRepository.prototype.getMember = async () => null;
  prisma.react.findUnique = async () => null;
  const ok = await toggleCommentReactService({
    currentUserId: 99,
    postId: 10,
    commentId: 7,
    reactType: ReactType.angry,
  });
  assert.equal(ok.action, "added");

  // Concurrent comment deletion inside tx -> 404
  prisma.comment.updateMany = async () => ({ count: 0 });
  await assert.rejects(
    () =>
      toggleCommentReactService({
        currentUserId: 99,
        postId: 10,
        commentId: 7,
        reactType: ReactType.angry,
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
});

// =========================================================================
// Remove Comment React
// =========================================================================

test("removeCommentReact: removes existing reaction (200) and is idempotent when absent", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  CommentRepository.prototype.findByIdWithImage = async () => makeComment(7, 10);

  let decrementArgs = null;
  prisma.react.findUnique = async () => ({
    id: 60,
    postId: null,
    commentId: 7,
    userId: 1,
    reactType: "egg",
  });
  prisma.react.deleteMany = async () => ({ count: 1 });
  prisma.comment.updateMany = async (args) => {
    decrementArgs = args;
    return { count: 1 };
  };
  prisma.comment.findUnique = async () => defaultCounts();

  const removedRes = await runController(removeCommentReactController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
  });
  assert.equal(removedRes.statusCode, 200);
  assert.equal(removedRes.jsonCalls[0].data.removed, true);
  assert.deepEqual(decrementArgs, {
    where: { id: 7, postId: 10, eggCount: { gt: 0 } },
    data: { eggCount: { decrement: 1 } },
  });

  // Idempotent when absent
  let updatedComment = false;
  prisma.react.findUnique = async () => null;
  prisma.comment.updateMany = async () => {
    updatedComment = true;
    return { count: 1 };
  };
  const noopRes = await runController(removeCommentReactController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
  });
  assert.equal(noopRes.statusCode, 200);
  assert.equal(noopRes.jsonCalls[0].data.removed, false);
  assert.equal(updatedComment, false);
});

test("removeCommentReact: enforces parameter & access guards and throws 409 on persistent conflict", async () => {
  const badCommentId = await runController(removeCommentReactController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "abc" },
  });
  assert.equal(badCommentId.statusCode, 400);

  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { status: PostStatus.rejected });
  CommentRepository.prototype.findByIdWithImage = async () => makeComment(7, 10);
  await assert.rejects(
    () =>
      removeCommentReactService({
        currentUserId: 20,
        postId: 10,
        commentId: 7,
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  prisma.react.findUnique = async () => ({
    id: 60,
    postId: null,
    commentId: 7,
    userId: 1,
    reactType: "love",
  });
  prisma.react.deleteMany = async () => ({ count: 0 });
  await assert.rejects(
    () =>
      removeCommentReactService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
      }),
    (err) => err instanceof AppError && err.statusCode === 409,
  );
});

// =========================================================================
// List Comment Reacts
// =========================================================================

test("listCommentReacts: returns reactions ordered id desc with reactType filter, empty filter ignored, counts, myReaction, and pagination", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  CommentRepository.prototype.findByIdWithImage = async () => makeComment(7, 10);

  const rows = [
    {
      id: 1,
      postId: null,
      commentId: 7,
      userId: 2,
      reactType: "love",
      user: { id: 2, name: "U2", username: "u2", publicId: "p2", image: null },
    },
    {
      id: 2,
      postId: null,
      commentId: 7,
      userId: 3,
      reactType: "egg",
      user: { id: 3, name: "U3", username: "u3", publicId: "p3", image: null },
    },
    {
      id: 3,
      postId: null,
      commentId: 7,
      userId: 1,
      reactType: "egg",
      user: { id: 1, name: "U1", username: "u1", publicId: "p1", image: null },
    },
    {
      id: 4,
      postId: null,
      commentId: 7,
      userId: 4,
      reactType: "egg",
      user: { id: 4, name: "U4", username: "u4", publicId: "p4", image: null },
    },
  ];

  const matches = (row, where) => {
    if (where.commentId !== undefined && row.commentId !== where.commentId)
      return false;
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
  prisma.comment.findUnique = async () => ({
    loveCount: 1,
    hahaCount: 0,
    eggCount: 3,
    wowCount: 0,
    sadCount: 0,
    angryCount: 0,
  });

  const page1 = await runController(listCommentReactsController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    query: { reactType: "egg", limit: "2" },
  });
  assert.equal(page1.statusCode, 200);
  assert.deepEqual(
    page1.jsonCalls[0].data.reacts.map((r) => r.id),
    [4, 3],
  );
  assert.equal(page1.jsonCalls[0].data.hasMore, true);
  assert.equal(page1.jsonCalls[0].data.nextCursor, 3);
  assert.deepEqual(page1.jsonCalls[0].data.myReaction, {
    id: 3,
    reactType: "egg",
  });

  // Empty whitespace reactType treated as omitted
  const allPage = await runController(listCommentReactsController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    query: { reactType: "   ", limit: "10" },
  });
  assert.equal(allPage.statusCode, 200);
  assert.deepEqual(
    allPage.jsonCalls[0].data.reacts.map((r) => r.id),
    [4, 3, 2, 1],
  );
});

test("listCommentReacts: rejects invalid cursor (400), enforces canViewPost (403), and validates query params", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  CommentRepository.prototype.findByIdWithImage = async () => makeComment(7, 10);
  prisma.react.findFirst = async () => null;

  await assert.rejects(
    () =>
      listCommentReactsService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
        limit: 10,
        cursor: 999,
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  const badType = await runController(listCommentReactsController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    query: { reactType: "like" },
  });
  assert.equal(badType.statusCode, 400);

  const badLimit = await runController(listCommentReactsController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    query: { limit: "51" },
  });
  assert.equal(badLimit.statusCode, 400);

  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { isPrivate: true });
  CommentRepository.prototype.findByIdWithImage = async () => null;
  await assert.rejects(
    () =>
      listCommentReactsService({
        currentUserId: 1,
        postId: 10,
        commentId: 999,
        limit: 10,
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});
