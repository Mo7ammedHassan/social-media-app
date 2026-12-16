require("ts-node").register({ files: true });

process.env.NODE_ENV ||= "test";
process.env.JWT_TOKEN_SECRET_KEY ||= "test-access-secret";
process.env.JWT_REFRESH_SECRET_KEY ||= "test-refresh-secret";
process.env.JWT_TOKEN_EXPIRES_IN_MS ||= "900000";
process.env.JWT_REFRESH_TOKEN_EXPIRES_IN_MS ||= "1296000000";
process.env.BCRYPT_SALT ||= "4";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const defaultUserMethods = {
  findUnique: async () => null,
  findFirst: async () => null,
  update: async (args) => ({ id: args.where.id, ...args.data }),
  count: async () => 0,
  create: async (args) => ({ id: 1, ...args.data }),
};

const defaultSessionMethods = {
  create: async (args) => ({ id: 100, ...args.data }),
  findUnique: async () => null,
  deleteMany: async () => ({ count: 0 }),
  update: async (args) => ({ id: args.where.id, ...args.data }),
  updateMany: async () => ({ count: 1 }),
};

const defaultVerificationCodeMethods = {
  create: async (args) => ({ id: 200, ...args.data }),
  findFirst: async () => null,
  deleteMany: async () => ({ count: 1 }),
};

const defaultNotificationsMethods = {
  create: async (args) => ({ id: 300, ...args.data }),
};

const prisma = {
  user: { ...defaultUserMethods },
  loginSession: { ...defaultSessionMethods },
  verificationCode: { ...defaultVerificationCodeMethods },
  notifications: { ...defaultNotificationsMethods },
  $transaction: async (cb) => cb(prisma),
};

const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = { exports: { __esModule: true, default: prisma } };

const environment = require("../src/config/environment").default;
const authRouter = require("../src/apis/auth/auth.router").default;
const generateToken = require("../src/utils/generate-token").default;
const hashRefreshToken = require("../src/utils/hash-refresh-token").default;
const { emailSender, buildTransportConfig } = require("../src/utils/email-sender");
const {
  VERIFICATION_CODE_TYPES,
  hashVerificationCode,
} = require("../src/utils/verification-code");
const cookieOptionsModule = require("../src/options/cookie-options");
const cookieOptions = cookieOptionsModule.default;
const { clearRefreshCookieOptions } = cookieOptionsModule;
const AppError = require("../src/utils/app-error").default;
const validate = require("../src/middlewares/validate-body.middleware").default;

const refreshTokenService =
  require("../src/apis/auth/refresh-token/service").default;
const refreshTokenController =
  require("../src/apis/auth/refresh-token/controller").default;
const forgotPasswordService =
  require("../src/apis/auth/forgot-password/service").default;
const { forgotPasswordSchema } = require("../src/apis/auth/forgot-password/validation");
const resetPasswordService =
  require("../src/apis/auth/reset-password/service").default;
const resetPasswordController =
  require("../src/apis/auth/reset-password/controller").default;
const { resetPasswordSchema } = require("../src/apis/auth/reset-password/validation");
const sendVerificationEmailService =
  require("../src/apis/auth/send-verification-email/service").default;
const verifyEmailService =
  require("../src/apis/auth/verify-email/service").default;
const { verifyEmailSchema } = require("../src/apis/auth/verify-email/validation");
const changePasswordService =
  require("../src/apis/auth/change-password/service").default;
const changePasswordController =
  require("../src/apis/auth/change-password/controller").default;
const { changePasswordSchema } = require("../src/apis/auth/change-password/validation");
const logoutAllController =
  require("../src/apis/auth/logout-all/controller").default;
const getMeService = require("../src/apis/auth/me/service").default;
const getMeController = require("../src/apis/auth/me/controller").default;

const originalSendEmail = emailSender.sendEmail;

afterEach(() => {
  Object.assign(prisma.user, defaultUserMethods);
  Object.assign(prisma.loginSession, defaultSessionMethods);
  Object.assign(prisma.verificationCode, defaultVerificationCodeMethods);
  Object.assign(prisma.notifications, defaultNotificationsMethods);
  prisma.$transaction = async (cb) => cb(prisma);
  emailSender.sendEmail = originalSendEmail;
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
      cookiesSet: [],
      clearedCookies: [],
      jsonCalls: [],
      cookie(name, value, options) {
        this.cookiesSet.push({ name, value, options });
        return this;
      },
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

test("1. authRouter registers all 11 auth & account routes with expected methods and middleware", () => {
  const expected = [
    { path: "/register", method: "post", stackLength: 2 },
    { path: "/login", method: "post", stackLength: 2 },
    { path: "/logout", method: "post", stackLength: 1 },
    { path: "/refresh-token", method: "post", stackLength: 1 },
    { path: "/forgot-password", method: "post", stackLength: 2 },
    { path: "/reset-password", method: "post", stackLength: 2 },
    { path: "/me", method: "get", stackLength: 2 },
    { path: "/logout-all", method: "post", stackLength: 2 },
    { path: "/send-verification-email", method: "post", stackLength: 2 },
    { path: "/verify-email", method: "post", stackLength: 3 },
    { path: "/change-password", method: "patch", stackLength: 3 },
  ];

  const routeLayers = authRouter.stack.filter((layer) => layer.route);
  assert.equal(routeLayers.length, expected.length);

  for (const item of expected) {
    const layer = routeLayers.find(
      (entry) =>
        entry.route.path === item.path && entry.route.methods[item.method],
    );
    assert.ok(layer, `Expected ${item.method.toUpperCase()} ${item.path}`);
    assert.equal(
      layer.route.stack.length,
      item.stackLength,
      `Unexpected middleware count for ${item.method.toUpperCase()} ${item.path}`,
    );
  }
});

test("2. generateToken creates unique JWTs with jti even when called consecutively in the same ms", () => {
  const t1 = generateToken(5, environment.JWT_REFRESH_SECRET_KEY, "15d");
  const t2 = generateToken(5, environment.JWT_REFRESH_SECRET_KEY, "15d");
  assert.notEqual(t1, t2);
  assert.notEqual(hashRefreshToken(t1), hashRefreshToken(t2));
});

test("3. refreshToken rotates active session, sets new cookie, and rejects missing/expired/invalid tokens", async () => {
  const oldRefreshToken = generateToken(
    10,
    environment.JWT_REFRESH_SECRET_KEY,
    "15d",
  );
  const oldHashed = hashRefreshToken(oldRefreshToken);
  const revokedUpdates = [];
  const createdSessions = [];

  prisma.loginSession.findUnique = async (args) => {
    if (args.where.refreshToken === oldHashed) {
      return {
        id: 55,
        userId: 10,
        refreshToken: oldHashed,
        revokedAt: null,
        expireAt: new Date(Date.now() + 60 * 60 * 1000),
      };
    }
    return null;
  };
  prisma.user.findUnique = async () => ({
    id: 10,
    email: "user10@example.com",
    role: "user",
    isBlocked: false,
    deletedAt: null,
  });
  prisma.loginSession.updateMany = async (args) => {
    revokedUpdates.push(args);
    return { count: 1 };
  };
  prisma.loginSession.create = async (args) => {
    createdSessions.push(args.data);
    return { id: 56, ...args.data };
  };

  const res = await runController(refreshTokenController, {
    cookies: { refreshToken: oldRefreshToken },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonCalls[0].status, "success");
  assert.ok(res.jsonCalls[0].token);
  assert.equal(res.cookiesSet.length, 1);
  assert.equal(res.cookiesSet[0].name, "refreshToken");
  assert.notEqual(res.cookiesSet[0].value, oldRefreshToken);
  assert.deepEqual(res.cookiesSet[0].options, cookieOptions);
  assert.equal(createdSessions.length, 1);
  assert.equal(
    createdSessions[0].refreshToken,
    hashRefreshToken(res.cookiesSet[0].value),
  );
  assert.equal(revokedUpdates[0].where.id, 55);

  // Missing cookie -> 401 + clearCookie
  await assert.rejects(
    () => runController(refreshTokenController, { cookies: undefined }),
    (err) => err instanceof AppError && err.statusCode === 401,
  );

  // Invalid JWT -> 401 + clearCookie
  const badResError = await new Promise((resolve) => {
    const cleared = [];
    refreshTokenController(
      { cookies: { refreshToken: "not-a-valid-jwt" } },
      {
        clearCookie(name, options) {
          cleared.push({ name, options });
        },
        cookie() {},
        status() {
          return this;
        },
        json() {},
      },
      (err) => resolve({ err, cleared }),
    );
  });
  assert.ok(badResError.err instanceof AppError);
  assert.equal(badResError.err.statusCode, 401);
  assert.equal(badResError.cleared.length, 1);
  assert.deepEqual(badResError.cleared[0].options, clearRefreshCookieOptions);

  // Expired session in DB -> 401 + revokes session
  const expiredSessionRevokes = [];
  prisma.loginSession.findUnique = async () => ({
    id: 57,
    userId: 10,
    refreshToken: oldHashed,
    revokedAt: null,
    expireAt: new Date(Date.now() - 1000),
  });
  prisma.loginSession.update = async (args) => {
    expiredSessionRevokes.push(args.where.id);
    return { id: args.where.id, revokedAt: args.data.revokedAt };
  };
  await assert.rejects(
    () => refreshTokenService(oldRefreshToken),
    (err) => err instanceof AppError && err.statusCode === 401,
  );
  assert.deepEqual(expiredSessionRevokes, [57]);
});

test("3b. refreshToken detects reuse and concurrent rotation races and revokes all user sessions", async () => {
  const token = generateToken(20, environment.JWT_REFRESH_SECRET_KEY, "15d");
  const hashed = hashRefreshToken(token);
  const revokeAllCalls = [];

  prisma.loginSession.findUnique = async () => ({
    id: 70,
    userId: 20,
    refreshToken: hashed,
    revokedAt: new Date("2026-12-01T00:00:00.000Z"),
    expireAt: new Date(Date.now() + 60000),
  });
  prisma.loginSession.updateMany = async (args) => {
    revokeAllCalls.push(args);
    return { count: 3 };
  };

  await assert.rejects(
    () => refreshTokenService(token),
    (err) => err instanceof AppError && err.statusCode === 401,
  );
  assert.equal(revokeAllCalls.length, 1);
  assert.deepEqual(revokeAllCalls[0].where, { userId: 20, revokedAt: null });

  // Concurrent rotation race: initial findUnique sees revokedAt: null, updateMany returns 0
  const raceCalls = [];
  prisma.loginSession.findUnique = async () => ({
    id: 71,
    userId: 20,
    refreshToken: hashed,
    revokedAt: null,
    expireAt: new Date(Date.now() + 60000),
  });
  prisma.user.findUnique = async () => ({
    id: 20,
    isBlocked: false,
    deletedAt: null,
  });
  prisma.loginSession.updateMany = async (args) => {
    raceCalls.push(args);
    return { count: 0 };
  };

  await assert.rejects(
    () => refreshTokenService(token),
    (err) => err instanceof AppError && err.statusCode === 401,
  );
  assert.equal(raceCalls.length, 2);
  assert.deepEqual(raceCalls[1].where, { userId: 20, revokedAt: null });

  // Deleted -> 401, Blocked -> 403 (both revoke all sessions)
  prisma.user.findUnique = async () => ({
    id: 20,
    isBlocked: false,
    deletedAt: new Date(),
  });
  await assert.rejects(
    () => refreshTokenService(token),
    (err) => err instanceof AppError && err.statusCode === 401,
  );

  prisma.user.findUnique = async () => ({
    id: 20,
    isBlocked: true,
    deletedAt: null,
  });
  await assert.rejects(
    () => refreshTokenService(token),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

test("4. forgotPassword hashes OTP, emails user, emits notification, and prevents email enumeration", async () => {
  const sentEmails = [];
  const createdCodes = [];
  const deletedCodes = [];
  const createdNotifications = [];

  emailSender.sendEmail = async (payload) => {
    sentEmails.push(payload);
  };
  prisma.user.findUnique = async () => ({
    id: 30,
    email: "active@example.com",
    isBlocked: false,
    deletedAt: null,
  });
  prisma.verificationCode.deleteMany = async (args) => {
    deletedCodes.push(args);
    return { count: 0 };
  };
  prisma.verificationCode.create = async (args) => {
    createdCodes.push(args.data);
    return { id: 1, ...args.data };
  };
  prisma.notifications.create = async (args) => {
    createdNotifications.push(args.data);
    return { id: 1, ...args.data };
  };

  const okRes = await forgotPasswordService("active@example.com");
  assert.equal(
    okRes.message,
    "If an account with that email exists, a password reset code has been sent.",
  );
  assert.equal(deletedCodes.length, 1);
  assert.equal(createdCodes.length, 1);
  assert.equal(createdCodes[0].type, VERIFICATION_CODE_TYPES.PASSWORD_RESET);
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, "active@example.com");
  const match = sentEmails[0].text.match(/\b(\d{6})\b/);
  assert.ok(match, "Email text must contain a 6-digit OTP");
  assert.equal(createdCodes[0].code, hashVerificationCode(match[1]));
  assert.equal(createdNotifications.length, 1);
  assert.equal(createdNotifications[0].actionType, "PASSWORD_RESET_REQUESTED");

  // Missing, deleted, and blocked users return identical generic response with zero side effects
  for (const userState of [
    null,
    { id: 31, email: "del@example.com", isBlocked: false, deletedAt: new Date() },
    { id: 32, email: "blk@example.com", isBlocked: true, deletedAt: null },
  ]) {
    prisma.user.findUnique = async () => userState;
    const res = await forgotPasswordService("probe@example.com");
    assert.equal(res.message, okRes.message);
  }
  assert.equal(sentEmails.length, 1);
  assert.equal(createdCodes.length, 1);

  const invalidEmailErr = await runMiddleware(validate(forgotPasswordSchema), {
    body: { email: "bad-email" },
  });
  assert.ok(invalidEmailErr instanceof AppError);
  assert.equal(invalidEmailErr.statusCode, 400);
});

test("5. resetPassword validates code, updates password, revokes sessions, emits notification, and handles races", async () => {
  const code = "654321";
  const hashedCode = hashVerificationCode(code);
  const updatedUsers = [];
  const revokedSessions = [];
  const notifications = [];

  prisma.user.findUnique = async () => ({
    id: 40,
    email: "reset@example.com",
    isBlocked: false,
    deletedAt: null,
  });
  prisma.verificationCode.findFirst = async (args) => {
    if (
      args.where.userId === 40 &&
      args.where.code === hashedCode &&
      args.where.type === VERIFICATION_CODE_TYPES.PASSWORD_RESET
    ) {
      return { id: 88, userId: 40, code: hashedCode };
    }
    return null;
  };
  prisma.verificationCode.deleteMany = async () => ({ count: 1 });
  prisma.user.update = async (args) => {
    updatedUsers.push(args);
    return { id: args.where.id };
  };
  prisma.loginSession.updateMany = async (args) => {
    revokedSessions.push(args);
    return { count: 2 };
  };
  prisma.notifications.create = async (args) => {
    notifications.push(args.data);
    return { id: 1, ...args.data };
  };

  const res = await runController(resetPasswordController, {
    body: {
      email: "reset@example.com",
      code,
      newPassword: "NewPassword1!",
      confirmNewPassword: "NewPassword1!",
    },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.clearedCookies.length, 1);
  assert.equal(updatedUsers.length, 1);
  assert.ok(
    await bcrypt.compare("NewPassword1!", updatedUsers[0].data.password),
  );
  assert.equal(revokedSessions.length, 1);
  assert.deepEqual(revokedSessions[0].where, { userId: 40, revokedAt: null });
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].actionType, "PASSWORD_CHANGED");

  // Concurrent code consumption returns count 0 -> 400
  prisma.verificationCode.deleteMany = async () => ({ count: 0 });
  await assert.rejects(
    () =>
      resetPasswordService({
        email: "reset@example.com",
        code,
        newPassword: "NewPassword1!",
      }),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  // Blocked user -> 403
  prisma.user.findUnique = async () => ({
    id: 40,
    email: "reset@example.com",
    isBlocked: true,
    deletedAt: null,
  });
  await assert.rejects(
    () =>
      resetPasswordService({
        email: "reset@example.com",
        code,
        newPassword: "NewPassword1!",
      }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );

  // Validation rejects mismatched confirmNewPassword
  const mismatchErr = await runMiddleware(validate(resetPasswordSchema), {
    body: {
      email: "reset@example.com",
      code,
      newPassword: "NewPassword1!",
      confirmNewPassword: "Different1!",
    },
  });
  assert.ok(mismatchErr instanceof AppError);
  assert.equal(mismatchErr.statusCode, 400);
});

test("6. sendVerificationEmail and verifyEmail handle OTP creation, verification, and guards", async () => {
  let sentCode = null;
  const verifiedUpdates = [];

  emailSender.sendEmail = async (payload) => {
    const match = payload.text.match(/\b(\d{6})\b/);
    sentCode = match ? match[1] : null;
  };
  prisma.user.findUnique = async () => ({
    id: 50,
    email: "verify@example.com",
    isEmailVerified: false,
    deletedAt: null,
  });
  let storedCodeRecord = null;
  prisma.verificationCode.create = async (args) => {
    storedCodeRecord = { id: 91, ...args.data };
    return storedCodeRecord;
  };

  const sendRes = await sendVerificationEmailService(50);
  assert.equal(sendRes.message, "Verification code sent to your email.");
  assert.ok(sentCode);
  assert.equal(storedCodeRecord.type, VERIFICATION_CODE_TYPES.EMAIL_VERIFICATION);
  assert.equal(storedCodeRecord.code, hashVerificationCode(sentCode));

  prisma.verificationCode.findFirst = async (args) => {
    if (
      args.where.userId === 50 &&
      args.where.code === hashVerificationCode(sentCode) &&
      args.where.type === VERIFICATION_CODE_TYPES.EMAIL_VERIFICATION
    ) {
      return storedCodeRecord;
    }
    return null;
  };
  prisma.verificationCode.deleteMany = async () => ({ count: 1 });
  prisma.user.update = async (args) => {
    verifiedUpdates.push(args);
    return { id: args.where.id, ...args.data };
  };

  const verifyRes = await verifyEmailService(50, sentCode);
  assert.equal(verifyRes.message, "Email verified successfully.");
  assert.equal(verifiedUpdates.length, 1);
  assert.equal(verifiedUpdates[0].data.isEmailVerified, true);

  // Wrong code -> 400
  await assert.rejects(
    () => verifyEmailService(50, "000000"),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  // Already verified -> 400 on both endpoints
  prisma.user.findUnique = async () => ({
    id: 50,
    email: "verify@example.com",
    isEmailVerified: true,
    deletedAt: null,
  });
  await assert.rejects(
    () => sendVerificationEmailService(50),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  await assert.rejects(
    () => verifyEmailService(50, sentCode),
    (err) => err instanceof AppError && err.statusCode === 400,
  );

  const badOtpErr = await runMiddleware(validate(verifyEmailSchema), {
    body: { code: "123" },
  });
  assert.ok(badOtpErr instanceof AppError);
  assert.equal(badOtpErr.statusCode, 400);
});

test("7. changePassword verifies currentPassword, updates hash, revokes sessions, and rejects invalid inputs", async () => {
  const oldHash = await bcrypt.hash("OldPass1!", 4);
  const updatedUsers = [];
  const revokedSessions = [];
  const notifications = [];

  prisma.user.findUnique = async () => ({
    id: 60,
    email: "change@example.com",
    password: oldHash,
    deletedAt: null,
  });
  prisma.user.update = async (args) => {
    updatedUsers.push(args);
    return { id: args.where.id };
  };
  prisma.loginSession.updateMany = async (args) => {
    revokedSessions.push(args);
    return { count: 2 };
  };
  prisma.notifications.create = async (args) => {
    notifications.push(args.data);
    return { id: 1, ...args.data };
  };

  // Wrong current password -> 400 without side effects
  await assert.rejects(
    () => changePasswordService(60, "WrongPass1!", "NewPass1!"),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  assert.equal(updatedUsers.length, 0);
  assert.equal(revokedSessions.length, 0);

  const res = await runController(changePasswordController, {
    user: { id: 60, role: "user", email: "change@example.com" },
    body: {
      currentPassword: "OldPass1!",
      newPassword: "NewPass1!",
      confirmNewPassword: "NewPass1!",
    },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.clearedCookies.length, 1);
  assert.equal(updatedUsers.length, 1);
  assert.ok(await bcrypt.compare("NewPass1!", updatedUsers[0].data.password));
  assert.equal(revokedSessions.length, 1);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].actionType, "PASSWORD_CHANGED");

  // Validation rejects identical newPassword and mismatched confirmNewPassword
  const samePassErr = await runMiddleware(validate(changePasswordSchema), {
    body: {
      currentPassword: "OldPass1!",
      newPassword: "OldPass1!",
      confirmNewPassword: "OldPass1!",
    },
  });
  assert.ok(samePassErr instanceof AppError);
  assert.equal(samePassErr.statusCode, 400);

  const mismatchErr = await runMiddleware(validate(changePasswordSchema), {
    body: {
      currentPassword: "OldPass1!",
      newPassword: "NewPass1!",
      confirmNewPassword: "OtherPass1!",
    },
  });
  assert.ok(mismatchErr instanceof AppError);
  assert.equal(mismatchErr.statusCode, 400);
});

test("8. logoutAll revokes all user sessions and clears refresh cookie", async () => {
  const revokedCalls = [];
  prisma.loginSession.updateMany = async (args) => {
    revokedCalls.push(args);
    return { count: 4 };
  };

  const res = await runController(logoutAllController, {
    user: { id: 70, role: "user", email: "user70@example.com" },
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(revokedCalls[0].where, { userId: 70, revokedAt: null });
  assert.equal(res.clearedCookies.length, 1);
  assert.deepEqual(res.clearedCookies[0].options, clearRefreshCookieOptions);
});

test("9. getMe projects safe account summary without password and returns 404 when missing", async () => {
  let receivedArgs;
  prisma.user.findFirst = async (args) => {
    receivedArgs = args;
    return {
      id: 80,
      publicId: "pub-80",
      username: "user-80",
      name: "User 80",
      email: "user80@example.com",
      role: "user",
      isEmailVerified: true,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      updatedAt: new Date("2026-12-02T00:00:00.000Z"),
      image: null,
    };
  };

  const res = await runController(getMeController, {
    user: { id: 80, role: "user", email: "user80@example.com" },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(receivedArgs.where.id, 80);
  assert.equal(receivedArgs.where.deletedAt, null);
  assert.equal(receivedArgs.select.password, undefined);
  assert.equal(res.jsonCalls[0].data.user.email, "user80@example.com");

  prisma.user.findFirst = async () => null;
  await assert.rejects(
    () => getMeService(80),
    (err) => err instanceof AppError && err.statusCode === 404,
  );
});

test("10. buildTransportConfig resolves service names, SMTP hosts, and missing credentials", () => {
  assert.deepEqual(
    buildTransportConfig({
      EMAIL_HOST: "gmail",
      EMAIL_PORT: 587,
      EMAIL_USER: "sender@gmail.com",
      EMAIL_PASSWORD: "app-password",
    }),
    {
      service: "gmail",
      auth: { user: "sender@gmail.com", pass: "app-password" },
    },
  );

  assert.deepEqual(
    buildTransportConfig({
      EMAIL_HOST: "smtp.example.com",
      EMAIL_PORT: 587,
      EMAIL_USER: "user@example.com",
      EMAIL_PASSWORD: "secret",
    }),
    {
      host: "smtp.example.com",
      port: 587,
      secure: false,
      auth: { user: "user@example.com", pass: "secret" },
    },
  );

  assert.deepEqual(
    buildTransportConfig({
      EMAIL_HOST: "smtp.example.com",
      EMAIL_PORT: 465,
      EMAIL_USER: "user@example.com",
      EMAIL_PASSWORD: "secret",
    }),
    {
      host: "smtp.example.com",
      port: 465,
      secure: true,
      auth: { user: "user@example.com", pass: "secret" },
    },
  );

  assert.equal(
    buildTransportConfig({
      EMAIL_HOST: "",
      EMAIL_PORT: 587,
      EMAIL_USER: "user@example.com",
      EMAIL_PASSWORD: "secret",
    }),
    null,
  );
  assert.equal(
    buildTransportConfig({
      EMAIL_HOST: "gmail",
      EMAIL_PORT: 587,
      EMAIL_USER: "",
      EMAIL_PASSWORD: "secret",
    }),
    null,
  );
  assert.equal(
    buildTransportConfig({
      EMAIL_HOST: "gmail",
      EMAIL_PORT: 587,
      EMAIL_USER: "user@example.com",
      EMAIL_PASSWORD: "",
    }),
    null,
  );
});
