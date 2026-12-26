require("ts-node").register({ files: true });

process.env.JWT_TOKEN_SECRET_KEY ||= "test-access-secret";
process.env.JWT_REFRESH_SECRET_KEY ||= "test-refresh-secret";
process.env.JWT_TOKEN_EXPIRES_IN_MS ||= "900000";
process.env.JWT_REFRESH_TOKEN_EXPIRES_IN_MS ||= "1296000000";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const defaultUserMethods = {
  findUnique: async () => null,
  update: async (args) => ({ id: args.where.id, ...args.data }),
  count: async () => 0,
  create: async (args) => ({ id: 1, ...args.data }),
};

const defaultSessionMethods = {
  create: async (args) => ({ id: 1, ...args.data }),
  findUnique: async () => null,
  deleteMany: async () => ({ count: 0 }),
  update: async (args) => ({ id: args.where.id, ...args.data }),
};

const defaultNotificationsMethods = {
  create: async (args) => ({ id: 1, ...args.data }),
};

const prisma = {
  user: { ...defaultUserMethods },
  loginSession: { ...defaultSessionMethods },
  profile: { create: async (args) => ({ id: 1, ...args.data }) },
  notifications: { ...defaultNotificationsMethods },
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const environment = require("../src/config/environment").default;
const authRouter = require("../src/apis/auth/auth.router").default;
const { registerSchema } = require("../src/apis/auth/register/validation");
const createAuthTokens = require("../src/utils/auth-tokens").default;
const cookieOptionsModule = require("../src/options/cookie-options");
const cookieOptions = cookieOptionsModule.default;
const { clearRefreshCookieOptions } = cookieOptionsModule;
const { authenticate } = require("../src/middlewares/authentication");
const loginService = require("../src/apis/auth/login/service").default;
const logoutService = require("../src/apis/auth/logout/service").default;
const logoutController = require("../src/apis/auth/logout/controller").default;
const UserRepository = require("../src/Repositories/user.repository").default;
const hashRefreshToken = require("../src/utils/hash-refresh-token").default;
const AppError = require("../src/utils/app-error").default;
const validate = require("../src/middlewares/validate-body.middleware").default;

afterEach(() => {
  Object.assign(prisma.user, defaultUserMethods);
  Object.assign(prisma.loginSession, defaultSessionMethods);
  Object.assign(prisma.notifications, defaultNotificationsMethods);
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

test("Fix #2: authRouter attaches validation middleware to POST /register", () => {
  const registerLayer = authRouter.stack.find(
    (layer) => layer.route?.path === "/register" && layer.route.methods.post,
  );
  assert.ok(registerLayer, "POST /register route must exist");
  assert.equal(
    registerLayer.route.stack.length,
    3,
    "POST /register must have rate limiter + validate middleware + controller",
  );
});

test("Fix #2: registerSchema validates name, password match, dateOfBirth, and dbo alias", async () => {
  const validPayload = {
    name: "  Mohamed Hassan  ",
    email: "  Mohamed@Example.COM ",
    password: "Password1!",
    confirmPassword: "Password1!",
    dateOfBirth: "2000-05-15",
  };
  const parsed = registerSchema.parse(validPayload);
  assert.equal(parsed.name, "Mohamed Hassan");
  assert.equal(parsed.email, "mohamed@example.com");
  assert.equal(parsed.dateOfBirth, "2000-05-15");

  const parsedWithDbo = registerSchema.parse({
    name: "Ali",
    email: "ali@example.com",
    password: "Password1!",
    confirmPassword: "Password1!",
    dbo: "2001-01-20",
  });
  assert.equal(parsedWithDbo.dateOfBirth, "2001-01-20");

  assert.throws(() =>
    registerSchema.parse({
      email: "ali@example.com",
      password: "Password1!",
      confirmPassword: "Password1!",
      dateOfBirth: "2001-01-20",
    }),
  );

  assert.throws(() =>
    registerSchema.parse({
      name: "Ali",
      email: "ali@example.com",
      password: "Password1!",
      confirmPassword: "Password2!",
      dateOfBirth: "2001-01-20",
    }),
  );

  assert.throws(() =>
    registerSchema.parse({
      name: "Ali",
      email: "ali@example.com",
      password: "Password1!",
      confirmPassword: "Password1!",
      dateOfBirth: "2000-02-31",
    }),
  );

  const err = await runMiddleware(validate(registerSchema), {
    body: {
      name: "Kid",
      email: "kid@example.com",
      password: "Password1!",
      confirmPassword: "Password1!",
      dateOfBirth: "2024-01-01",
    },
  });
  assert.ok(err instanceof AppError);
  assert.equal(err.statusCode, 400);
});

test("Fix #3: createAuthTokens sets expireAt using JWT_REFRESH_TOKEN_EXPIRES_IN_MS and cookieOptions uses maxAge", async () => {
  const before = Date.now();
  const { token, refreshToken, expireAt } = await createAuthTokens(42);
  const after = Date.now();

  assert.ok(token);
  assert.ok(refreshToken);

  const refreshMs = Number(environment.JWT_REFRESH_TOKEN_EXPIRES_IN_MS);
  assert.ok(expireAt.getTime() >= before + refreshMs - 100);
  assert.ok(expireAt.getTime() <= after + refreshMs + 100);
  assert.equal(cookieOptions.maxAge, refreshMs);
  assert.equal(cookieOptions.expires, undefined);
  assert.equal(clearRefreshCookieOptions.maxAge, undefined);
  assert.equal(clearRefreshCookieOptions.expires, undefined);
});

test("Fix #4: authenticate rejects soft-deleted (401) and blocked (403) users", async () => {
  const accessToken = jwt.sign({ id: 10 }, environment.JWT_TOKEN_SECRET_KEY, {
    expiresIn: "5m",
  });

  prisma.user.findUnique = async () => ({
    id: 10,
    email: "deleted@example.com",
    role: "user",
    isBlocked: false,
    deletedAt: new Date("2026-12-01T00:00:00.000Z"),
  });
  const deletedErr = await runMiddleware(authenticate, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  assert.ok(deletedErr instanceof AppError);
  assert.equal(deletedErr.statusCode, 401);

  prisma.user.findUnique = async () => ({
    id: 10,
    email: "blocked@example.com",
    role: "user",
    isBlocked: true,
    deletedAt: null,
  });
  const blockedErr = await runMiddleware(authenticate, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  assert.ok(blockedErr instanceof AppError);
  assert.equal(blockedErr.statusCode, 403);

  prisma.user.findUnique = async () => ({
    id: 10,
    email: "active@example.com",
    role: "user",
    isBlocked: false,
    deletedAt: null,
  });
  const req = { headers: { authorization: `Bearer ${accessToken}` } };
  const okErr = await runMiddleware(authenticate, req);
  assert.equal(okErr, null);
  assert.deepEqual(req.user, {
    id: 10,
    role: "user",
    email: "active@example.com",
  });
});

test("Fix #4: loginService rejects deleted users (400) and blocked users (403 after password check)", async () => {
  const passwordHash = await bcrypt.hash("Password1!", 4);

  prisma.user.findUnique = async () => ({
    id: 11,
    email: "deleted@example.com",
    name: "Deleted",
    password: passwordHash,
    isBlocked: false,
    deletedAt: new Date(),
  });
  await assert.rejects(
    () => loginService("deleted@example.com", "Password1!"),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  prisma.user.findUnique = async () => ({
    id: 12,
    email: "blocked@example.com",
    name: "Blocked",
    password: passwordHash,
    isBlocked: true,
    deletedAt: null,
  });
  await assert.rejects(
    () => loginService("blocked@example.com", "WrongPassword1!"),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  await assert.rejects(
    () => loginService("blocked@example.com", "Password1!"),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

test("Fix #5: UserRepository.updateById passes isBlocked instead of isBlock", async () => {
  let receivedArgs;
  prisma.user.update = async (args) => {
    receivedArgs = args;
    return { id: args.where.id, ...args.data };
  };

  const repo = new UserRepository();
  await repo.updateById(7, { isBlocked: true, isEmailVerified: true });

  assert.equal(receivedArgs.where.id, 7);
  assert.equal(receivedArgs.data.isBlocked, true);
  assert.equal(receivedArgs.data.isEmailVerified, true);
  assert.equal("isBlock" in receivedArgs.data, false);
});

test("logoutService and logoutController handle missing cookies and already-revoked sessions safely", async () => {
  let revokedIds = [];
  const rawToken = "sample-refresh-token";
  const hashed = hashRefreshToken(rawToken);

  prisma.loginSession.findUnique = async (args) => {
    if (args.where.refreshToken === hashed) {
      return { id: 99, refreshToken: hashed, revokedAt: null };
    }
    return null;
  };
  prisma.loginSession.update = async (args) => {
    revokedIds.push(args.where.id);
    return { id: args.where.id, revokedAt: args.data.revokedAt };
  };

  await logoutService(rawToken);
  assert.deepEqual(revokedIds, [99]);

  prisma.loginSession.findUnique = async () => ({
    id: 99,
    refreshToken: hashed,
    revokedAt: new Date(),
  });
  await logoutService(rawToken);
  assert.deepEqual(revokedIds, [99]);

  const res = await runController(logoutController, { cookies: undefined });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.jsonCalls, ["Logout successfully"]);
  assert.equal(res.clearedCookies[0].name, "refreshToken");
  assert.deepEqual(res.clearedCookies[0].options, clearRefreshCookieOptions);
});
