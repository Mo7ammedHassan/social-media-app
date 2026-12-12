require("ts-node").register({ files: true });

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { afterEach, test } = require("node:test");

const defaultCommentMethods = {
  findUnique: async () => null,
  findFirst: async () => null,
  findMany: async () => [],
  create: async (args) => ({
    id: 1,
    postId: args.data.postId,
    userId: args.data.userId,
    content: args.data.content,
    imageId: args.data.imageId ?? null,
    createdAt: new Date("2026-12-10T01:00:00.000Z"),
    updatedAt: new Date("2026-12-10T01:00:00.000Z"),
    user: {
      id: args.data.userId,
      name: "Test User",
      username: "test-user",
      publicId: "pub-1",
      image: null,
    },
    image: null,
  }),
  update: async (args) => ({
    id: args.where.id,
    postId: 10,
    userId: 1,
    content: args.data.content ?? "updated",
    imageId: args.data.imageId ?? null,
    createdAt: new Date("2026-12-10T01:00:00.000Z"),
    updatedAt: new Date("2026-12-10T01:05:00.000Z"),
    user: {
      id: 1,
      name: "Test User",
      username: "test-user",
      publicId: "pub-1",
      image: null,
    },
    image: null,
  }),
  deleteMany: async () => ({ count: 0 }),
};

const defaultPostMethods = {
  findUnique: async () => null,
  findMany: async () => [],
  updateMany: async () => ({ count: 0 }),
};

const defaultImageMethods = {
  create: async (args) => ({
    id: 99,
    publicId: args.data.publicId,
    fileName: args.data.fileName,
    filePath: args.data.filePath,
    orderIndex: 1,
    description: null,
    createdAt: new Date("2026-12-10T01:00:00.000Z"),
  }),
  deleteMany: async () => ({ count: 0 }),
};

const prisma = {
  comment: { ...defaultCommentMethods },
  post: { ...defaultPostMethods },
  image: { ...defaultImageMethods },
  friends: { findFirst: async () => null, findMany: async () => [] },
  membersOfGroup: { findFirst: async () => null, findMany: async () => [] },
  $transaction: async (callback) => callback(prisma),
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const PostRepositoryModule = require("../src/Repositories/post.repository");
const PostRepository = PostRepositoryModule.default;
const { PostStatus } = PostRepositoryModule;
const CommentRepositoryModule = require("../src/Repositories/comment.repository");
const CommentRepository = CommentRepositoryModule.default;
const { commentInclude } = CommentRepositoryModule;
const GroupRepository = require("../src/Repositories/group.repository").default;
const FriendRepository = require("../src/Repositories/friends.repository").default;
const GroupRole = require("../src/enums/group-role").default;
const AppError = require("../src/utils/app-error").default;

const createCommentService =
  require("../src/apis/posts/comments/create-comment/service").default;
const createCommentController =
  require("../src/apis/posts/comments/create-comment/controller").default;
const listCommentsService =
  require("../src/apis/posts/comments/list-comments/service").default;
const listCommentsController =
  require("../src/apis/posts/comments/list-comments/controller").default;
const updateCommentService =
  require("../src/apis/posts/comments/update-comment/service").default;
const updateCommentController =
  require("../src/apis/posts/comments/update-comment/controller").default;
const deleteCommentService =
  require("../src/apis/posts/comments/delete-comment/service").default;
const deleteCommentController =
  require("../src/apis/posts/comments/delete-comment/controller").default;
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
const originalCommentProto = {
  findByIdWithImage: CommentRepository.prototype.findByIdWithImage,
  createCommentAndIncrementCount:
    CommentRepository.prototype.createCommentAndIncrementCount,
  listByPost: CommentRepository.prototype.listByPost,
  updateComment: CommentRepository.prototype.updateComment,
  deleteCommentAndDecrementCount:
    CommentRepository.prototype.deleteCommentAndDecrementCount,
};

const createdTempFiles = [];

const makeTempFile = (name = "comment-img.png") => {
  const filePath = path.join(
    os.tmpdir(),
    `fb-clone-test-${Date.now()}-${Math.random().toString(16).slice(2)}-${name}`,
  );
  fs.writeFileSync(filePath, "fake-image-bytes");
  createdTempFiles.push(filePath);
  return filePath;
};

afterEach(() => {
  Object.assign(PostRepository.prototype, originalPostProto);
  Object.assign(GroupRepository.prototype, originalGroupProto);
  Object.assign(FriendRepository.prototype, originalFriendProto);
  Object.assign(CommentRepository.prototype, originalCommentProto);
  prisma.comment = { ...defaultCommentMethods };
  prisma.post = { ...defaultPostMethods };
  prisma.image = { ...defaultImageMethods };
  prisma.$transaction = async (callback) => callback(prisma);

  while (createdTempFiles.length > 0) {
    const filePath = createdTempFiles.pop();
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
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

const makeCommentRow = (id, userId, createdAtIso, overrides = {}) => ({
  id,
  postId: 10,
  userId,
  content: `Comment ${id}`,
  imageId: null,
  createdAt: new Date(createdAtIso),
  updatedAt: new Date(createdAtIso),
  user: {
    id: userId,
    name: `User ${userId}`,
    username: `user-${userId}`,
    publicId: `pub-${userId}`,
    image: null,
  },
  image: null,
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
// Projection & Route registration
// =========================================================================

test("commentInclude uses publicAuthorSelect without sensitive user fields", () => {
  assertSafeAuthorSelect(commentInclude.user.select);
  assert.deepEqual(commentInclude.image.select, {
    id: true,
    publicId: true,
    fileName: true,
    filePath: true,
  });
});

test("postRouter registers all four comment endpoints under /:postId/comments", () => {
  const routes = postRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
    }));

  assert.ok(
    routes.some((r) => r.path === "/:postId/comments" && r.methods.includes("post")),
  );
  assert.ok(
    routes.some((r) => r.path === "/:postId/comments" && r.methods.includes("get")),
  );
  assert.ok(
    routes.some(
      (r) =>
        r.path === "/:postId/comments/:commentId" && r.methods.includes("patch"),
    ),
  );
  assert.ok(
    routes.some(
      (r) =>
        r.path === "/:postId/comments/:commentId" && r.methods.includes("delete"),
    ),
  );
});

// =========================================================================
// Create Comment
// =========================================================================

test("createComment: creates text-only comment and atomically increments commentCount", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  let postUpdateArgs = null;
  let createdCommentArgs = null;
  prisma.post.updateMany = async (args) => {
    postUpdateArgs = args;
    return { count: 1 };
  };
  prisma.comment.create = async (args) => {
    createdCommentArgs = args;
    return makeCommentRow(101, 1, "2026-12-10T01:00:00.000Z", {
      content: args.data.content,
    });
  };

  const res = await runController(createCommentController, {
    user: { id: 1 },
    params: { postId: "10" },
    body: { content: "  Nice post!  " },
  });

  assert.equal(res.statusCode, 201);
  assert.equal(res.jsonCalls[0].success, true);
  assert.equal(res.jsonCalls[0].data.content, "Nice post!");
  assert.deepEqual(postUpdateArgs, {
    where: { id: 10, deletedAt: null, status: PostStatus.approved },
    data: { commentCount: { increment: 1 } },
  });
  assert.equal(createdCommentArgs.data.imageId, null);
  assertSafeAuthorSelect(createdCommentArgs.include.user.select);
});

test("createComment: allows image-only comment storing empty string content", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  const tempPath = makeTempFile("only-img.png");

  let createdImageArgs = null;
  let createdCommentArgs = null;
  prisma.post.updateMany = async () => ({ count: 1 });
  prisma.image.create = async (args) => {
    createdImageArgs = args;
    return { id: 55, ...args.data };
  };
  prisma.comment.create = async (args) => {
    createdCommentArgs = args;
    return makeCommentRow(102, 1, "2026-12-10T01:00:00.000Z", {
      content: args.data.content,
      imageId: args.data.imageId,
      image: {
        id: 55,
        publicId: createdImageArgs.data.publicId,
        fileName: "only-img.png",
        filePath: tempPath,
      },
    });
  };

  const res = await runController(createCommentController, {
    user: { id: 1 },
    params: { postId: "10" },
    body: {},
    file: { originalname: "only-img.png", path: tempPath },
  });

  assert.equal(res.statusCode, 201);
  assert.equal(createdCommentArgs.data.content, "");
  assert.equal(createdCommentArgs.data.imageId, 55);
  assert.equal(createdImageArgs.data.filePath, tempPath);
  assert.equal(fs.existsSync(tempPath), true);
});

test("createComment: allows non-member to comment on approved public group post", async () => {
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { group: { id: 7, isPrivate: false } });
  GroupRepository.prototype.getMember = async () => null;
  prisma.post.updateMany = async () => ({ count: 1 });
  prisma.comment.create = async (args) =>
    makeCommentRow(103, 99, "2026-12-10T01:00:00.000Z", {
      content: args.data.content,
    });

  const result = await createCommentService({
    currentUserId: 99,
    postId: 10,
    content: "Public group comment",
  });

  assert.equal(result.id, 103);
  assert.equal(result.content, "Public group comment");
});

test("createComment: rejects empty content without image with 400", async () => {
  const res = await runController(createCommentController, {
    user: { id: 1 },
    params: { postId: "10" },
    body: { content: "   " },
  });

  assert.equal(res.statusCode, 400);
  assert.equal(res.jsonCalls[0].success, false);
});

test("createComment: rejects content > 5000 chars and cleans up uploaded file", async () => {
  const tempPath = makeTempFile("too-long.png");

  const res = await runController(createCommentController, {
    user: { id: 1 },
    params: { postId: "10" },
    body: { content: "a".repeat(5001) },
    file: { originalname: "too-long.png", path: tempPath },
  });

  assert.equal(res.statusCode, 400);
  assert.equal(fs.existsSync(tempPath), false);
});

test("createComment: rejects invalid postId and cleans up uploaded file", async () => {
  const tempPath = makeTempFile("bad-id.png");

  const res = await runController(createCommentController, {
    user: { id: 1 },
    params: { postId: "abc" },
    body: { content: "hello" },
    file: { originalname: "bad-id.png", path: tempPath },
  });

  assert.equal(res.statusCode, 400);
  assert.equal(fs.existsSync(tempPath), false);
});

test("createComment: rejects missing/deleted post with 404 and cleans up file", async () => {
  const tempPath = makeTempFile("deleted-post.png");
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { deletedAt: new Date() });

  await assert.rejects(
    () =>
      createCommentService({
        currentUserId: 1,
        postId: 10,
        content: "hello",
        image: { publicId: "p1", fileName: "deleted-post.png", filePath: tempPath },
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
  assert.equal(fs.existsSync(tempPath), false);
});

test("createComment: rejects pending/rejected post with 403 and cleans up file", async () => {
  const tempPath = makeTempFile("pending-post.png");
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { status: PostStatus.pending });

  await assert.rejects(
    () =>
      createCommentService({
        currentUserId: 20, // even post author cannot comment on pending post
        postId: 10,
        content: "hello",
        image: { publicId: "p1", fileName: "pending-post.png", filePath: tempPath },
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
  assert.equal(fs.existsSync(tempPath), false);
});

test("createComment: enforces canViewPost across private group, private profile, Only-Me, and deleted shared root", async () => {
  const cases = [
    {
      name: "private group non-member",
      post: makeAccessPost(10, { group: { id: 5, isPrivate: true } }),
      setup: () => {
        GroupRepository.prototype.getMember = async () => null;
      },
    },
    {
      name: "private profile non-friend",
      post: makeAccessPost(10, {
        author: { id: 20, profile: { isPrivate: true } },
      }),
      setup: () => {
        FriendRepository.prototype.areAcceptedFriends = async () => false;
      },
    },
    {
      name: "Only-Me post",
      post: makeAccessPost(10, { isPrivate: true }),
      setup: () => {},
    },
    {
      name: "shared post with deleted parent",
      post: makeAccessPost(10, { parentPostId: 99 }),
      setup: () => {},
      byId: (id) => (id === 10 ? makeAccessPost(10, { parentPostId: 99 }) : null),
    },
  ];

  for (const c of cases) {
    c.setup();
    PostRepository.prototype.findPostAccessData = async (id) =>
      c.byId ? c.byId(id) : c.post;
    const tempPath = makeTempFile("forbidden.png");

    await assert.rejects(
      () =>
        createCommentService({
          currentUserId: 1,
          postId: 10,
          content: "blocked",
          image: { publicId: "p1", fileName: "forbidden.png", filePath: tempPath },
        }),
      (err) => err instanceof AppError && err.statusCode === 403,
      `Failed case: ${c.name}`,
    );
    assert.equal(fs.existsSync(tempPath), false);
  }
});

test("createComment: cleans up uploaded file when post.updateMany returns count 0 (concurrent delete race)", async () => {
  const tempPath = makeTempFile("race.png");
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  prisma.post.updateMany = async () => ({ count: 0 });

  await assert.rejects(
    () =>
      createCommentService({
        currentUserId: 1,
        postId: 10,
        content: "hello",
        image: { publicId: "p1", fileName: "race.png", filePath: tempPath },
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
  assert.equal(fs.existsSync(tempPath), false);
});

// =========================================================================
// List Comments (Two-Bucket Keyset Cursor Pagination)
// =========================================================================

const createInMemoryCommentsStore = (rows) => {
  const matchesFilter = (row, where) => {
    if (!where) return true;
    if (where.postId !== undefined && row.postId !== where.postId) return false;
    if (where.id !== undefined && row.id !== where.id) return false;
    if (where.userId !== undefined) {
      if (typeof where.userId === "number" && row.userId !== where.userId) {
        return false;
      }
      if (
        typeof where.userId === "object" &&
        where.userId.not !== undefined &&
        row.userId === where.userId.not
      ) {
        return false;
      }
    }
    if (where.OR) {
      return where.OR.some((branch) => {
        if (branch.createdAt && branch.createdAt.gt !== undefined) {
          return row.createdAt.getTime() > branch.createdAt.gt.getTime();
        }
        if (branch.createdAt instanceof Date && branch.id?.gt !== undefined) {
          return (
            row.createdAt.getTime() === branch.createdAt.getTime() &&
            row.id > branch.id.gt
          );
        }
        return false;
      });
    }
    return true;
  };

  prisma.comment.findFirst = async ({ where }) => {
    const found = rows.find((r) => matchesFilter(r, where));
    return found ?? null;
  };

  prisma.comment.findMany = async ({ where, take }) => {
    const filtered = rows
      .filter((r) => matchesFilter(r, where))
      .sort((a, b) => {
        const diff = a.createdAt.getTime() - b.createdAt.getTime();
        return diff !== 0 ? diff : a.id - b.id;
      });
    return take !== undefined ? filtered.slice(0, take) : filtered;
  };
};

test("listComments: places current user's comments first (oldest->newest) then other users' comments (oldest->newest) across pages", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  // Interleaved timestamps across current user (userId=1) and others (userId=2,3)
  const store = [
    makeCommentRow(1, 2, "2026-12-10T01:00:00.000Z"),
    makeCommentRow(2, 1, "2026-12-10T01:01:00.000Z"),
    makeCommentRow(3, 3, "2026-12-10T01:02:00.000Z"),
    makeCommentRow(4, 1, "2026-12-10T01:03:00.000Z"),
    makeCommentRow(5, 1, "2026-12-10T01:03:00.000Z"), // tie-break by id asc
    makeCommentRow(6, 2, "2026-12-10T01:04:00.000Z"),
  ];
  createInMemoryCommentsStore(store);

  // Page 1 (limit=2): inside Bucket 0 -> [2, 4]
  const page1 = await listCommentsService({
    currentUserId: 1,
    postId: 10,
    limit: 2,
  });
  assert.deepEqual(
    page1.comments.map((c) => c.id),
    [2, 4],
  );
  assert.equal(page1.hasMore, true);
  assert.equal(page1.nextCursor, 4);

  // Page 2 (cursor=4, limit=2): crosses Bucket 0 -> Bucket 1 -> [5, 1]
  const page2 = await listCommentsService({
    currentUserId: 1,
    postId: 10,
    limit: 2,
    cursor: page1.nextCursor,
  });
  assert.deepEqual(
    page2.comments.map((c) => c.id),
    [5, 1],
  );
  assert.equal(page2.hasMore, true);
  assert.equal(page2.nextCursor, 1);

  // Page 3 (cursor=1, limit=2): inside Bucket 1 -> [3, 6], exact end -> hasMore false
  const page3 = await listCommentsService({
    currentUserId: 1,
    postId: 10,
    limit: 2,
    cursor: page2.nextCursor,
  });
  assert.deepEqual(
    page3.comments.map((c) => c.id),
    [3, 6],
  );
  assert.equal(page3.hasMore, false);
  assert.equal(page3.nextCursor, null);
});

test("listComments: handles exact boundary when last item of Bucket 0 ends the page", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  const store = [
    makeCommentRow(10, 1, "2026-12-10T01:00:00.000Z"),
    makeCommentRow(11, 1, "2026-12-10T01:01:00.000Z"),
    makeCommentRow(12, 2, "2026-12-10T01:02:00.000Z"),
  ];
  createInMemoryCommentsStore(store);

  const page1 = await listCommentsService({
    currentUserId: 1,
    postId: 10,
    limit: 2,
  });
  assert.deepEqual(
    page1.comments.map((c) => c.id),
    [10, 11],
  );
  assert.equal(page1.hasMore, true);
  assert.equal(page1.nextCursor, 11);

  const page2 = await listCommentsService({
    currentUserId: 1,
    postId: 10,
    limit: 2,
    cursor: 11,
  });
  assert.deepEqual(
    page2.comments.map((c) => c.id),
    [12],
  );
  assert.equal(page2.hasMore, false);
  assert.equal(page2.nextCursor, null);
});

test("listComments: handles user with zero comments on post", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);

  const store = [
    makeCommentRow(21, 2, "2026-12-10T01:00:00.000Z"),
    makeCommentRow(22, 3, "2026-12-10T01:01:00.000Z"),
  ];
  createInMemoryCommentsStore(store);

  const page = await listCommentsService({
    currentUserId: 1,
    postId: 10,
    limit: 10,
  });
  assert.deepEqual(
    page.comments.map((c) => c.id),
    [21, 22],
  );
  assert.equal(page.hasMore, false);
  assert.equal(page.nextCursor, null);
});

test("listComments: rejects cursor belonging to another post or missing with 400", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  createInMemoryCommentsStore([
    makeCommentRow(50, 2, "2026-12-10T01:00:00.000Z", { postId: 999 }),
  ]);

  await assert.rejects(
    () =>
      listCommentsService({
        currentUserId: 1,
        postId: 10,
        limit: 10,
        cursor: 50,
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
});

test("listComments: enforces post visibility and validates query parameters", async () => {
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { isPrivate: true });

  await assert.rejects(
    () =>
      listCommentsService({
        currentUserId: 1,
        postId: 10,
        limit: 10,
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  const badLimit = await runController(listCommentsController, {
    user: { id: 1 },
    params: { postId: "10" },
    query: { limit: "51" },
  });
  assert.equal(badLimit.statusCode, 400);

  const badCursor = await runController(listCommentsController, {
    user: { id: 1 },
    params: { postId: "10" },
    query: { cursor: "0" },
  });
  assert.equal(badCursor.statusCode, 400);

  const badPostId = await runController(listCommentsController, {
    user: { id: 1 },
    params: { postId: "-1" },
    query: {},
  });
  assert.equal(badPostId.statusCode, 400);
});

// =========================================================================
// Update Comment
// =========================================================================

test("updateComment: author updates text and replaces image, deleting old Image row & file on disk", async () => {
  const oldPath = makeTempFile("old.png");
  const newPath = makeTempFile("new.png");
  let deletedImageWhere = null;

  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  prisma.comment.findUnique = async () => ({
    id: 7,
    postId: 10,
    userId: 1,
    content: "old text",
    imageId: 40,
    image: { id: 40, publicId: "old-p", fileName: "old.png", filePath: oldPath },
  });
  prisma.comment.findFirst = async () => ({
    id: 7,
    postId: 10,
    userId: 1,
    content: "old text",
    imageId: 40,
    image: { id: 40, publicId: "old-p", fileName: "old.png", filePath: oldPath },
  });
  prisma.image.create = async (args) => ({ id: 41, ...args.data });
  prisma.image.deleteMany = async (args) => {
    deletedImageWhere = args.where;
    return { count: 1 };
  };
  prisma.comment.update = async (args) =>
    makeCommentRow(7, 1, "2026-12-10T01:00:00.000Z", {
      content: args.data.content,
      imageId: args.data.imageId,
      image: {
        id: 41,
        publicId: "new-p",
        fileName: "new.png",
        filePath: newPath,
      },
    });

  const res = await runController(updateCommentController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    body: { content: "  new text  " },
    file: { originalname: "new.png", path: newPath },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.content, "new text");
  assert.equal(res.jsonCalls[0].data.image.id, 41);
  assert.deepEqual(deletedImageWhere, { id: 40 });
  assert.equal(fs.existsSync(oldPath), false);
  assert.equal(fs.existsSync(newPath), true);
});

test("updateComment: author removes image when non-empty content remains", async () => {
  const oldPath = makeTempFile("remove-me.png");
  let deletedImageWhere = null;

  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  const existing = {
    id: 7,
    postId: 10,
    userId: 1,
    content: "Keep this text",
    imageId: 40,
    image: {
      id: 40,
      publicId: "old-p",
      fileName: "remove-me.png",
      filePath: oldPath,
    },
  };
  prisma.comment.findUnique = async () => existing;
  prisma.comment.findFirst = async () => existing;
  prisma.image.deleteMany = async (args) => {
    deletedImageWhere = args.where;
    return { count: 1 };
  };
  prisma.comment.update = async (args) =>
    makeCommentRow(7, 1, "2026-12-10T01:00:00.000Z", {
      content: "Keep this text",
      imageId: args.data.imageId,
      image: null,
    });

  const res = await runController(updateCommentController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    body: { removeImage: "true" },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].data.imageId, null);
  assert.deepEqual(deletedImageWhere, { id: 40 });
  assert.equal(fs.existsSync(oldPath), false);
});

test("updateComment: rejects update that leaves comment with empty content and no image", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  const existing = {
    id: 7,
    postId: 10,
    userId: 1,
    content: "",
    imageId: 40,
    image: { id: 40, publicId: "old-p", fileName: "img.png", filePath: "x.png" },
  };
  prisma.comment.findUnique = async () => existing;

  await assert.rejects(
    () =>
      updateCommentService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
        removeImage: true,
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
});

test("updateComment: rejects clearing text when comment has no image", async () => {
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  prisma.comment.findUnique = async () => ({
    id: 7,
    postId: 10,
    userId: 1,
    content: "text",
    imageId: null,
    image: null,
  });

  await assert.rejects(
    () =>
      updateCommentService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
        content: "",
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
});

test("updateComment: blocks post author or group admin from editing someone else's comment and cleans up file", async () => {
  const tempPath = makeTempFile("unauthorized-edit.png");
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { userId: 20, group: { id: 3, isPrivate: false } });
  prisma.comment.findUnique = async () => ({
    id: 7,
    postId: 10,
    userId: 1,
    content: "original",
    imageId: null,
    image: null,
  });

  await assert.rejects(
    () =>
      updateCommentService({
        currentUserId: 20, // post author, not comment author
        postId: 10,
        commentId: 7,
        content: "tampered",
        newImage: {
          publicId: "p1",
          fileName: "unauthorized-edit.png",
          filePath: tempPath,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
  assert.equal(fs.existsSync(tempPath), false);
});

test("updateComment: rejects mismatched postId (404), lost visibility (403), and removeImage + new file (400)", async () => {
  const tempPath = makeTempFile("conflict.png");
  const badBoth = await runController(updateCommentController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
    body: { removeImage: true },
    file: { originalname: "conflict.png", path: tempPath },
  });
  assert.equal(badBoth.statusCode, 400);
  assert.equal(fs.existsSync(tempPath), false);

  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { group: { id: 3, isPrivate: true } });
  prisma.comment.findUnique = async () => ({
    id: 7,
    postId: 999,
    userId: 1,
    content: "hi",
    imageId: null,
    image: null,
  });

  await assert.rejects(
    () =>
      updateCommentService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
        content: "edited",
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  prisma.comment.findUnique = async () => ({
    id: 7,
    postId: 10,
    userId: 1,
    content: "hi",
    imageId: null,
    image: null,
  });
  GroupRepository.prototype.getMember = async () => null;

  await assert.rejects(
    () =>
      updateCommentService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
        content: "edited",
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

// =========================================================================
// Delete Comment
// =========================================================================

test("deleteComment: comment author deletes comment, decrements commentCount with gt:0 guard, and deletes Image row & disk file", async () => {
  const imgPath = makeTempFile("delete-img.png");
  let deletedCommentWhere = null;
  let postDecrementArgs = null;
  let deletedImageWhere = null;

  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  const existing = {
    id: 7,
    postId: 10,
    userId: 1,
    content: "bye",
    imageId: 88,
    image: { id: 88, publicId: "p-88", fileName: "delete-img.png", filePath: imgPath },
  };
  prisma.comment.findUnique = async () => existing;
  prisma.comment.findFirst = async () => existing;
  prisma.comment.deleteMany = async (args) => {
    deletedCommentWhere = args.where;
    return { count: 1 };
  };
  prisma.post.updateMany = async (args) => {
    postDecrementArgs = args;
    return { count: 1 };
  };
  prisma.image.deleteMany = async (args) => {
    deletedImageWhere = args.where;
    return { count: 1 };
  };

  const res = await runController(deleteCommentController, {
    user: { id: 1 },
    params: { postId: "10", commentId: "7" },
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.jsonCalls[0].data, { commentId: 7 });
  assert.deepEqual(deletedCommentWhere, { id: 7, postId: 10 });
  assert.deepEqual(postDecrementArgs, {
    where: { id: 10, commentCount: { gt: 0 } },
    data: { commentCount: { decrement: 1 } },
  });
  assert.deepEqual(deletedImageWhere, { id: 88 });
  assert.equal(fs.existsSync(imgPath), false);
});

test("deleteComment: allows post author and group owner/admin to delete another user's comment", async () => {
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { userId: 20, group: { id: 5, isPrivate: false } });
  const existing = {
    id: 7,
    postId: 10,
    userId: 1,
    content: "bad comment",
    imageId: null,
    image: null,
  };
  prisma.comment.findUnique = async () => existing;
  prisma.comment.findFirst = async () => existing;
  prisma.comment.deleteMany = async () => ({ count: 1 });
  prisma.post.updateMany = async () => ({ count: 1 });

  // Post author
  const byPostAuthor = await deleteCommentService({
    currentUserId: 20,
    postId: 10,
    commentId: 7,
  });
  assert.deepEqual(byPostAuthor, { commentId: 7 });

  // Group admin
  GroupRepository.prototype.getMember = async () => ({ role: GroupRole.admin });
  const byGroupAdmin = await deleteCommentService({
    currentUserId: 30,
    postId: 10,
    commentId: 7,
  });
  assert.deepEqual(byGroupAdmin, { commentId: 7 });

  // Group owner
  GroupRepository.prototype.getMember = async () => ({ role: GroupRole.owner });
  const byGroupOwner = await deleteCommentService({
    currentUserId: 40,
    postId: 10,
    commentId: 7,
  });
  assert.deepEqual(byGroupOwner, { commentId: 7 });
});

test("deleteComment: blocks regular group member or unrelated user with 403", async () => {
  PostRepository.prototype.findPostAccessData = async () =>
    makeAccessPost(10, { userId: 20, group: { id: 5, isPrivate: false } });
  prisma.comment.findUnique = async () => ({
    id: 7,
    postId: 10,
    userId: 1,
    content: "comment",
    imageId: null,
    image: null,
  });
  GroupRepository.prototype.getMember = async () => ({ role: GroupRole.member });

  await assert.rejects(
    () =>
      deleteCommentService({
        currentUserId: 50,
        postId: 10,
        commentId: 7,
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

test("deleteComment: handles concurrent double-delete race without decrementing commentCount", async () => {
  let postUpdated = false;
  PostRepository.prototype.findPostAccessData = async () => makeAccessPost(10);
  const existing = {
    id: 7,
    postId: 10,
    userId: 1,
    content: "comment",
    imageId: null,
    image: null,
  };
  prisma.comment.findUnique = async () => existing;
  prisma.comment.findFirst = async () => existing;
  prisma.comment.deleteMany = async () => ({ count: 0 });
  prisma.post.updateMany = async () => {
    postUpdated = true;
    return { count: 1 };
  };

  await assert.rejects(
    () =>
      deleteCommentService({
        currentUserId: 1,
        postId: 10,
        commentId: 7,
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
  assert.equal(postUpdated, false);
});
