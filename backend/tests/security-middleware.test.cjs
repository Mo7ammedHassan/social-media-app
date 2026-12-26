require("ts-node").register({ files: true });

const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");

const xssMiddleware = require("../src/middlewares/xss").default;
const { sanitizeValue } = require("../src/middlewares/xss");

test("xssMiddleware sanitizes body, Express 5 req.query getter, and params while preserving credentials", async () => {
  const app = express();
  app.use(express.json());
  app.use(xssMiddleware);

  app.post("/echo/:name", xssMiddleware, (req, res) => {
    res.json({
      body: req.body,
      query: req.query,
      params: req.params,
      polluted: ({}).polluted ?? null,
    });
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  try {
    const port = server.address().port;
    const rawBody = JSON.stringify({
      content: "<script>alert(1)</script>Hello <b>world</b>",
      nested: { note: '<img src="x" onerror="alert(1)">' },
      tags: ["ok", "<script>bad()</script>tag"],
      password: "My<Pass>123&",
      confirmPassword: "My<Pass>123&",
      refreshToken: "tok<en>",
      code: "12<34",
    }).replace("{", '{"__proto__":{"polluted":true},');

    const res = await fetch(
      `http://127.0.0.1:${port}/echo/%3Cimg%20src=x%20onerror=alert(1)%3Eali?q=%3Cscript%3Ealert(1)%3C/script%3Etest`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: rawBody,
      },
    );

    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.body.content.includes("<script>"), false);
    assert.equal(data.body.content.includes("Hello"), true);
    assert.equal(data.body.nested.note.includes("<img"), false);
    assert.equal(data.body.tags[1], "tag");
    assert.equal(data.body.password, "My<Pass>123&");
    assert.equal(data.body.confirmPassword, "My<Pass>123&");
    assert.equal(data.body.refreshToken, "tok<en>");
    assert.equal(data.body.code, "12<34");
    assert.equal(Object.hasOwn(data.body, "__proto__"), false);
    assert.equal(data.polluted, null);
    assert.equal(data.query.q, "test");
    assert.equal(data.params.name.includes("<img"), false);
    assert.equal(data.params.name.includes("ali"), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("sanitizeValue handles circular objects safely without throwing", () => {
  const obj = { title: "<script>x</script>ok" };
  obj.self = obj;
  sanitizeValue(obj);
  assert.equal(obj.title, "ok");
  assert.equal(obj.self, obj);
});

test("helmet headers and rate limiting enforce 429 cleanly with Swagger-friendly CSP disabled", async () => {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 2,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: {
        status: "fail",
        message: "Too many requests, please try again later.",
      },
    }),
  );
  app.get("/ping", (_req, res) => res.json({ ok: true }));

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  try {
    const port = server.address().port;
    const r1 = await fetch(`http://127.0.0.1:${port}/ping`);
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get("x-powered-by"), null);
    assert.equal(r1.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r1.headers.get("cross-origin-resource-policy"), "cross-origin");
    assert.equal(r1.headers.get("content-security-policy"), null);
    assert.ok(r1.headers.get("ratelimit"));

    const r2 = await fetch(`http://127.0.0.1:${port}/ping`);
    assert.equal(r2.status, 200);

    const r3 = await fetch(`http://127.0.0.1:${port}/ping`);
    assert.equal(r3.status, 429);
    const body = await r3.json();
    assert.deepEqual(body, {
      status: "fail",
      message: "Too many requests, please try again later.",
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
