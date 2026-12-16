require("ts-node").register({ files: true });

process.env.NODE_ENV ||= "test";
process.env.JWT_TOKEN_SECRET_KEY ||= "test-access-secret";
process.env.JWT_REFRESH_SECRET_KEY ||= "test-refresh-secret";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { afterEach, test } = require("node:test");
const bcrypt = require("bcrypt");

const defaultUserMethods = {
  findUnique: async () => null,
  findFirst: async () => null,
  findMany: async () => [],
  update: async (args) => ({ id: args.where.id, ...args.data }),
  updateMany: async () => ({ count: 1 }),
  count: async () => 0,
};

const defaultProfileMethods = {
  findUnique: async () => null,
  update: async (args) => ({ userId: args.where.userId, ...args.data }),
};

const defaultImageMethods = {
  create: async (args) => ({ id: 500, ...args.data }),
  deleteMany: async () => ({ count: 1 }),
};

const defaultFriendsMethods = {
  findFirst: async () => null,
  findMany: async () => [],
};

const defaultSessionMethods = {
  updateMany: async () => ({ count: 1 }),
};

const defaultVerificationCodeMethods = {
  deleteMany: async () => ({ count: 1 }),
};

const prisma = {
  user: { ...defaultUserMethods },
  profile: { ...defaultProfileMethods },
  image: { ...defaultImageMethods },
  friends: { ...defaultFriendsMethods },
  loginSession: { ...defaultSessionMethods },
  verificationCode: { ...defaultVerificationCodeMethods },
  $transaction: async (cb) => cb(prisma),
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const userRouter = require("../src/apis/user/user.router").default;
const { updateProfileSchema } = require(
  "../src/apis/user/profile/update-data/validation",
);
const updateProfileController = require(
  "../src/apis/user/profile/update-data/controller",
).default;
const getProfileByUsernameService = require(
  "../src/apis/user/profile/get-profile-by-username/service",
).default;
const updateAvatarService = require(
  "../src/apis/user/avatar/update-avatar/service",
).default;
const updateAvatarController = require(
  "../src/apis/user/avatar/update-avatar/controller",
).default;
const removeAvatarService = require(
  "../src/apis/user/avatar/remove-avatar/service",
).default;
const updateCoverService = require(
  "../src/apis/user/cover/update-cover/service",
).default;
const updateCoverController = require(
  "../src/apis/user/cover/update-cover/controller",
).default;
const removeCoverService = require(
  "../src/apis/user/cover/remove-cover/service",
).default;
const searchUsersController = require(
  "../src/apis/user/search-users/controller",
).default;
const updateAccountService = require(
  "../src/apis/user/account/update-account/service",
).default;
const { updateAccountSchema } = require(
  "../src/apis/user/account/update-account/validation",
);
const deleteAccountController = require(
  "../src/apis/user/account/delete-account/controller",
).default;
const { deleteAccountSchema } = require(
  "../src/apis/user/account/delete-account/validation",
);
const { clearRefreshCookieOptions } = require("../src/options/cookie-options");
const AppError = require("../src/utils/app-error").default;
const validate = require("../src/middlewares/validate-body.middleware").default;

const tempFiles = [];

const createTempFile = async (prefix, sizeBytes = 16) => {
  const filePath = path.join(
    os.tmpdir(),
    `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}.png`,
  );
  await fs.writeFile(filePath, Buffer.alloc(sizeBytes, 1));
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
  Object.assign(prisma.user, defaultUserMethods);
  Object.assign(prisma.profile, defaultProfileMethods);
  Object.assign(prisma.image, defaultImageMethods);
  Object.assign(prisma.friends, defaultFriendsMethods);
  Object.assign(prisma.loginSession, defaultSessionMethods);
  Object.assign(prisma.verificationCode, defaultVerificationCodeMethods);
  prisma.$transaction = async (cb) => cb(prisma);

  while (tempFiles.length > 0) {
    const filePath = tempFiles.pop();
    await fs.rm(filePath, { force: true });
  }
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
      clearedCookies: [],
      jsonCalls: [],
      clearCookie(name, options) {
        this.clearedCookies.push({ name, options });
        return this;
      },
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

test("1. userRouter registers all 10 routes with safe ordering before /profile/:username", () => {
  const routeLayers = userRouter.stack.filter((layer) => layer.route);
  const routes = routeLayers.map((layer) => ({
    path: layer.route.path,
    methods: Object.keys(layer.route.methods),
  }));

  assert.equal(routes.length, 10);

  const findIndex = (targetPath, method) =>
    routes.findIndex(
      (r) => r.path === targetPath && r.methods.includes(method),
    );

  const searchIdx = findIndex("/search", "get");
  const patchMeIdx = findIndex("/me", "patch");
  const deleteMeIdx = findIndex("/me", "delete");
  const profileMeIdx = findIndex("/profile/me", "get");
  const profileUpdateIdx = findIndex("/profile/me/update-data", "patch");
  const avatarPatchIdx = findIndex("/profile/me/avatar", "patch");
  const avatarDeleteIdx = findIndex("/profile/me/avatar", "delete");
  const coverPatchIdx = findIndex("/profile/me/cover", "patch");
  const coverDeleteIdx = findIndex("/profile/me/cover", "delete");
  const byUsernameIdx = findIndex("/profile/:username", "get");

  for (const idx of [
    searchIdx,
    patchMeIdx,
    deleteMeIdx,
    profileMeIdx,
    profileUpdateIdx,
    avatarPatchIdx,
    avatarDeleteIdx,
    coverPatchIdx,
    coverDeleteIdx,
    byUsernameIdx,
  ]) {
    assert.ok(idx !== -1);
  }

  assert.ok(profileMeIdx < byUsernameIdx);
  assert.ok(profileUpdateIdx < byUsernameIdx);
  assert.ok(avatarPatchIdx < byUsernameIdx);
  assert.ok(avatarDeleteIdx < byUsernameIdx);
  assert.ok(coverPatchIdx < byUsernameIdx);
  assert.ok(coverDeleteIdx < byUsernameIdx);
});

test("2. updateProfileSchema validates flat req.body, transforms dateOfBirth, and controller returns updated profile", async () => {
  const parsed = updateProfileSchema.parse({
    bio: "  Backend engineer  ",
    gender: "male",
    dateOfBirth: "2000-05-15",
    city: null,
    isPrivate: true,
  });

  assert.equal(parsed.bio, "Backend engineer");
  assert.equal(parsed.gender, "male");
  assert.equal(parsed.city, null);
  assert.equal(parsed.isPrivate, true);
  assert.ok(parsed.dateOfBirth instanceof Date);
  assert.equal(parsed.dateOfBirth.toISOString(), "2000-05-15T00:00:00.000Z");

  const parsedIso = updateProfileSchema.parse({
    dateOfBirth: "1999-12-31T12:00:00.000Z",
  });
  assert.ok(parsedIso.dateOfBirth instanceof Date);

  for (const badBody of [
    {},
    { dateOfBirth: "2000-02-31" },
    { dateOfBirth: "2024-01-01" },
    { gender: "other" },
  ]) {
    const err = await runMiddleware(validate(updateProfileSchema), {
      body: badBody,
    });
    assert.ok(err instanceof AppError);
    assert.equal(err.statusCode, 400);
  }

  prisma.profile.update = async (args) => ({
    id: 1,
    userId: args.where.userId,
    ...args.data,
  });

  const res = await runController(updateProfileController, {
    user: { id: 7, role: "user", email: "u7@example.com" },
    body: { bio: "Updated bio", isPrivate: true },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].success, true);
  assert.equal(res.jsonCalls[0].data.bio, "Updated bio");
  assert.equal(res.jsonCalls[0].data.isPrivate, true);
});

test("3. getProfileByUsername rejects soft-deleted users (404) and enforces privacy with username included", async () => {
  prisma.user.findUnique = async () => ({
    id: 2,
    name: "Deleted User",
    username: "deleted-2",
    publicId: "pub-2",
    deletedAt: new Date(),
    image: null,
    profile: { id: 2, isPrivate: false, userId: 2 },
  });

  await assert.rejects(
    () => getProfileByUsernameService(1, "deleted-2"),
    (err) => err instanceof AppError && err.statusCode === 404,
  );

  prisma.user.findUnique = async () => ({
    id: 3,
    name: "Private User",
    username: "private-3",
    publicId: "pub-3",
    deletedAt: null,
    image: { filePath: "uploads/avatar.png" },
    profile: { id: 3, isPrivate: true, bio: "Secret", userId: 3 },
  });
  prisma.friends.findFirst = async () => null;

  const strangerView = await getProfileByUsernameService(1, "private-3");
  assert.equal(strangerView.isPrivate, true);
  assert.equal(strangerView.user.username, "private-3");
  assert.equal(strangerView.bio, undefined);

  prisma.friends.findFirst = async () => ({ id: 9, status: "accepted" });
  const friendView = await getProfileByUsernameService(1, "private-3");
  assert.equal(friendView.isFriend, true);
  assert.equal(friendView.bio, "Secret");
  assert.equal(friendView.user.username, "private-3");
});

test("4. updateAvatar replaces existing avatar, deletes old DB image & disk file, and cleans up on errors", async () => {
  const oldFile = await createTempFile("old-avatar");
  const newFile = await createTempFile("new-avatar");
  const deletedImageQueries = [];

  prisma.user.findFirst = async () => ({
    id: 10,
    imageId: 400,
    image: { id: 400, filePath: oldFile },
  });
  prisma.image.create = async (args) => ({
    id: 401,
    ...args.data,
  });
  prisma.image.deleteMany = async (args) => {
    deletedImageQueries.push(args);
    return { count: 1 };
  };

  const created = await updateAvatarService({
    userId: 10,
    file: {
      path: newFile,
      filename: path.basename(newFile),
      mimetype: "image/png",
      size: 1024,
    },
  });

  assert.equal(created.id, 401);
  assert.equal(created.filePath, newFile);
  assert.deepEqual(deletedImageQueries[0].where, { id: 400 });
  assert.equal(await fileExists(oldFile), false);
  assert.equal(await fileExists(newFile), true);

  // Missing file in controller -> 400
  await assert.rejects(
    () =>
      runController(updateAvatarController, {
        user: { id: 10, role: "user", email: "u10@example.com" },
        file: undefined,
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  // Invalid MIME -> 400 + cleanup temp file
  const badMimeFile = await createTempFile("bad-mime");
  await assert.rejects(
    () =>
      updateAvatarService({
        userId: 10,
        file: {
          path: badMimeFile,
          filename: path.basename(badMimeFile),
          mimetype: "application/pdf",
          size: 500,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  assert.equal(await fileExists(badMimeFile), false);

  // Oversized > 5MB -> 400 + cleanup temp file
  const bigFile = await createTempFile("big-avatar");
  await assert.rejects(
    () =>
      updateAvatarService({
        userId: 10,
        file: {
          path: bigFile,
          filename: path.basename(bigFile),
          mimetype: "image/jpeg",
          size: 5 * 1024 * 1024 + 1,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  assert.equal(await fileExists(bigFile), false);

  // User missing/deleted -> 404 + cleanup temp file
  const orphanFile = await createTempFile("orphan-avatar");
  prisma.user.findFirst = async () => null;
  await assert.rejects(
    () =>
      updateAvatarService({
        userId: 10,
        file: {
          path: orphanFile,
          filename: path.basename(orphanFile),
          mimetype: "image/webp",
          size: 500,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
  assert.equal(await fileExists(orphanFile), false);
});

test("5. removeAvatar deletes image & disk file and is idempotent when no avatar exists", async () => {
  const avatarFile = await createTempFile("remove-avatar");
  const updates = [];
  const deletedImages = [];

  prisma.user.findFirst = async () => ({
    id: 11,
    imageId: 600,
    image: { id: 600, filePath: avatarFile },
  });
  prisma.user.update = async (args) => {
    updates.push(args);
    return { id: args.where.id, ...args.data };
  };
  prisma.image.deleteMany = async (args) => {
    deletedImages.push(args);
    return { count: 1 };
  };

  const res1 = await removeAvatarService(11);
  assert.equal(res1.removed, true);
  assert.equal(updates[0].data.imageId, null);
  assert.deepEqual(deletedImages[0].where, { id: 600 });
  assert.equal(await fileExists(avatarFile), false);

  prisma.user.findFirst = async () => ({
    id: 11,
    imageId: null,
    image: null,
  });
  const res2 = await removeAvatarService(11);
  assert.equal(res2.removed, false);
});

test("6. searchUsers projects safe fields, batches friendship status, paginates, and validates query", async () => {
  let receivedSearchArgs;
  let receivedFriendArgs;

  prisma.user.findMany = async (args) => {
    receivedSearchArgs = args;
    return [
      {
        id: 30,
        publicId: "pub-30",
        username: "ali-30",
        name: "Ali Hassan",
        image: { filePath: "uploads/ali.png" },
        profile: { isPrivate: false },
      },
      {
        id: 25,
        publicId: "pub-25",
        username: "aliya-25",
        name: "Aliya",
        image: null,
        profile: { isPrivate: true },
      },
      {
        id: 20,
        publicId: "pub-20",
        username: "extra-20",
        name: "Extra",
        image: null,
        profile: null,
      },
    ];
  };
  prisma.friends.findMany = async (args) => {
    receivedFriendArgs = args;
    return [{ userId: 1, friendId: 30, status: "accepted" }];
  };

  const res = await runController(searchUsersController, {
    user: { id: 1, role: "user", email: "me@example.com" },
    query: { q: "  Ali  ", limit: "2", cursor: "40" },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(receivedSearchArgs.where.deletedAt, null);
  assert.equal(receivedSearchArgs.where.isBlocked, false);
  assert.deepEqual(receivedSearchArgs.where.id, { not: 1 });
  assert.equal(receivedSearchArgs.select.password, undefined);
  assert.equal(receivedSearchArgs.select.email, undefined);
  assert.equal(receivedSearchArgs.select.role, undefined);
  assert.equal(receivedSearchArgs.take, 3);
  assert.deepEqual(receivedSearchArgs.cursor, { id: 40 });
  assert.equal(receivedSearchArgs.skip, 1);
  assert.ok(receivedFriendArgs);

  assert.equal(res.jsonCalls[0].data.users.length, 2);
  assert.equal(res.jsonCalls[0].data.hasMore, true);
  assert.equal(res.jsonCalls[0].data.nextCursor, 25);
  assert.equal(res.jsonCalls[0].data.users[0].friendshipStatus, "accepted");
  assert.equal(res.jsonCalls[0].data.users[1].friendshipStatus, null);
  assert.equal(res.jsonCalls[0].data.users[1].isPrivate, true);

  for (const badQuery of [
    { q: "   " },
    { q: "a".repeat(101) },
    { q: "ali", limit: "0" },
    { q: "ali", limit: "51" },
    { q: "ali", cursor: "-5" },
  ]) {
    await assert.rejects(
      () =>
        runController(searchUsersController, {
          user: { id: 1, role: "user", email: "me@example.com" },
          query: badQuery,
        }),
      (err) => err instanceof AppError && err.statusCode === 400,
    );
  }
});

test("7. updateAccount updates User.name safely and validates input", async () => {
  prisma.user.findUnique = async () => ({ id: 15, deletedAt: null });
  prisma.user.findFirst = async () => ({ id: 15 });
  prisma.user.update = async (args) => ({
    id: 15,
    publicId: "pub-15",
    username: "user-15",
    name: args.data.name,
    email: "u15@example.com",
    role: "user",
    isEmailVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    image: null,
  });

  const updated = await updateAccountService(15, "New Name");
  assert.equal(updated.name, "New Name");

  const blankErr = await runMiddleware(validate(updateAccountSchema), {
    body: { name: "   " },
  });
  assert.ok(blankErr instanceof AppError);
  assert.equal(blankErr.statusCode, 400);

  prisma.user.findUnique = async () => ({ id: 15, deletedAt: new Date() });
  await assert.rejects(
    () => updateAccountService(15, "Valid Name"),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
});

test("8. deleteAccount verifies password, soft-deletes user, revokes sessions, clears cookie, and rejects wrong password", async () => {
  const passwordHash = await bcrypt.hash("CorrectPass1!", 4);
  const userUpdates = [];
  const sessionRevokes = [];
  const codeDeletes = [];

  prisma.user.findUnique = async () => ({
    id: 22,
    password: passwordHash,
    deletedAt: null,
  });
  prisma.user.updateMany = async (args) => {
    userUpdates.push(args);
    return { count: 1 };
  };
  prisma.loginSession.updateMany = async (args) => {
    sessionRevokes.push(args);
    return { count: 2 };
  };
  prisma.verificationCode.deleteMany = async (args) => {
    codeDeletes.push(args);
    return { count: 1 };
  };

  // Wrong password -> 400 with zero side effects
  await assert.rejects(
    () =>
      runController(deleteAccountController, {
        user: { id: 22, role: "user", email: "u22@example.com" },
        body: { password: "WrongPass1!" },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  assert.equal(userUpdates.length, 0);
  assert.equal(sessionRevokes.length, 0);

  const res = await runController(deleteAccountController, {
    user: { id: 22, role: "user", email: "u22@example.com" },
    body: { password: "CorrectPass1!" },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.clearedCookies.length, 1);
  assert.deepEqual(res.clearedCookies[0].options, clearRefreshCookieOptions);
  assert.equal(userUpdates.length, 1);
  assert.ok(userUpdates[0].data.deletedAt instanceof Date);
  assert.deepEqual(sessionRevokes[0].where, { userId: 22, revokedAt: null });
  assert.deepEqual(codeDeletes[0].where, { userId: 22 });

  const missingPwdErr = await runMiddleware(validate(deleteAccountSchema), {
    body: { password: "   " },
  });
  assert.ok(missingPwdErr instanceof AppError);
  assert.equal(missingPwdErr.statusCode, 400);
});

test("9. updateCover replaces existing cover, deletes old DB image & disk file, and cleans up on errors", async () => {
  const oldFile = await createTempFile("old-cover");
  const newFile = await createTempFile("new-cover");
  const deletedImageQueries = [];

  prisma.profile.findUnique = async () => ({
    id: 20,
    userId: 10,
    coverId: 700,
    cover: { id: 700, filePath: oldFile },
    user: { deletedAt: null },
  });
  prisma.image.create = async (args) => ({
    id: 701,
    ...args.data,
  });
  prisma.image.deleteMany = async (args) => {
    deletedImageQueries.push(args);
    return { count: 1 };
  };

  const created = await updateCoverService({
    userId: 10,
    file: {
      path: newFile,
      filename: path.basename(newFile),
      mimetype: "image/png",
      size: 1024,
    },
  });

  assert.equal(created.id, 701);
  assert.equal(created.filePath, newFile);
  assert.deepEqual(deletedImageQueries[0].where, { id: 700 });
  assert.equal(await fileExists(oldFile), false);
  assert.equal(await fileExists(newFile), true);

  // Missing file in controller -> 400
  await assert.rejects(
    () =>
      runController(updateCoverController, {
        user: { id: 10, role: "user", email: "u10@example.com" },
        file: undefined,
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  // Invalid MIME -> 400 + cleanup
  const badMimeFile = await createTempFile("bad-cover-mime");
  await assert.rejects(
    () =>
      updateCoverService({
        userId: 10,
        file: {
          path: badMimeFile,
          filename: path.basename(badMimeFile),
          mimetype: "text/plain",
          size: 500,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  assert.equal(await fileExists(badMimeFile), false);

  // Oversized > 5MB -> 400 + cleanup
  const bigFile = await createTempFile("big-cover");
  await assert.rejects(
    () =>
      updateCoverService({
        userId: 10,
        file: {
          path: bigFile,
          filename: path.basename(bigFile),
          mimetype: "image/jpeg",
          size: 5 * 1024 * 1024 + 1,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  assert.equal(await fileExists(bigFile), false);

  // Profile missing / user deleted -> 404 + cleanup
  const orphanFile = await createTempFile("orphan-cover");
  prisma.profile.findUnique = async () => null;
  await assert.rejects(
    () =>
      updateCoverService({
        userId: 10,
        file: {
          path: orphanFile,
          filename: path.basename(orphanFile),
          mimetype: "image/webp",
          size: 500,
        },
      }),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
  assert.equal(await fileExists(orphanFile), false);
});

test("10. removeCover deletes image & disk file and is idempotent when no cover exists", async () => {
  const coverFile = await createTempFile("remove-cover");
  const updates = [];
  const deletedImages = [];

  prisma.profile.findUnique = async () => ({
    id: 21,
    userId: 11,
    coverId: 800,
    cover: { id: 800, filePath: coverFile },
    user: { deletedAt: null },
  });
  prisma.profile.update = async (args) => {
    updates.push(args);
    return { userId: args.where.userId, ...args.data };
  };
  prisma.image.deleteMany = async (args) => {
    deletedImages.push(args);
    return { count: 1 };
  };

  const res1 = await removeCoverService(11);
  assert.equal(res1.removed, true);
  assert.equal(updates[0].data.coverId, null);
  assert.deepEqual(deletedImages[0].where, { id: 800 });
  assert.equal(await fileExists(coverFile), false);

  prisma.profile.findUnique = async () => ({
    id: 21,
    userId: 11,
    coverId: null,
    cover: null,
    user: { deletedAt: null },
  });
  const res2 = await removeCoverService(11);
  assert.equal(res2.removed, false);
});
