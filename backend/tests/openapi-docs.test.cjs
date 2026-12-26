require("ts-node").register({ files: true });

process.env.NODE_ENV ||= "test";
process.env.JWT_TOKEN_SECRET_KEY ||= "test-access-secret";
process.env.JWT_REFRESH_SECRET_KEY ||= "test-refresh-secret";
process.env.JWT_TOKEN_EXPIRES_IN_MS ||= "900000";
process.env.JWT_REFRESH_TOKEN_EXPIRES_IN_MS ||= "1296000000";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { test } = require("node:test");
const express = require("express");
const SwaggerParser = require("@apidevtools/swagger-parser");

// Stub Prisma client before loading routers so no DB connection is needed.
const prismaModule = require.resolve("../src/config/prisma-client.config");
require.cache[prismaModule] = {
  exports: {
    __esModule: true,
    default: new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === "$transaction") {
            return async () => ({});
          }
          return new Proxy(
            {},
            {
              get() {
                return async () => null;
              },
            },
          );
        },
      },
    ),
  },
};

const { buildOpenApiSpec, openApiSpec } = require("../src/docs/openapi");
const { mountSwaggerDocs } = require("../src/docs/swagger");

const authRouter = require("../src/apis/auth/auth.router").default;
const postRouter = require("../src/apis/posts/post.route").default;
const groupRouter = require("../src/apis/group/router").default;
const friendRouter = require("../src/apis/friend/router").default;
const userRouter = require("../src/apis/user/user.router").default;
const notificationsRouter = require("../src/apis/notifications/router").default;

const ROUTER_MOUNTS = [
  { prefix: "/auth", router: authRouter },
  { prefix: "/post", router: postRouter },
  { prefix: "/group", router: groupRouter },
  { prefix: "/friends", router: friendRouter },
  { prefix: "/user", router: userRouter },
  { prefix: "/notifications", router: notificationsRouter },
];

const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "options", "head"];

const expressPathToOpenApi = (prefix, routePath) => {
  const joined = routePath === "/" ? prefix : `${prefix}${routePath}`;
  return joined.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
};

const collectRegisteredEndpoints = () => {
  const endpoints = [];
  for (const { prefix, router } of ROUTER_MOUNTS) {
    for (const layer of router.stack) {
      if (!layer.route) continue;
      const openApiPath = expressPathToOpenApi(prefix, layer.route.path);
      const methods = Object.keys(layer.route.methods).filter(
        (m) => layer.route.methods[m] && HTTP_METHODS.includes(m.toLowerCase()),
      );
      for (const method of methods) {
        endpoints.push(`${method.toUpperCase()} ${openApiPath}`);
      }
    }
  }
  return endpoints.sort();
};

const collectDocumentedEndpoints = (spec) => {
  const endpoints = [];
  for (const [docPath, pathItem] of Object.entries(spec.paths || {})) {
    if (!pathItem) continue;
    for (const method of HTTP_METHODS) {
      if (pathItem[method]) {
        endpoints.push(`${method.toUpperCase()} ${docPath}`);
      }
    }
  }
  return endpoints.sort();
};

const resolveParameter = (param, spec) => {
  if ("$ref" in param && typeof param.$ref === "string") {
    const name = param.$ref.replace("#/components/parameters/", "");
    return spec.components?.parameters?.[name];
  }
  return param;
};

test("OpenAPI 3.0.3 specification validates cleanly with @apidevtools/swagger-parser", async () => {
  assert.equal(openApiSpec.openapi, "3.0.3");
  const validated = await SwaggerParser.validate(structuredClone(openApiSpec));
  assert.equal(validated.openapi, "3.0.3");
  assert.equal(validated.info.title, "Facebook Clone Backend API");
});

test("100% route parity between Express routers (app.ts mounts) and OpenAPI paths", () => {
  const appSource = fs.readFileSync(
    path.resolve(__dirname, "../src/app.ts"),
    "utf8",
  );
  const mountRegex = /app\.use\(\s*["']([^"']+)["']\s*,\s*([A-Za-z0-9_]+)\s*\)/g;
  const appMounts = [];
  let match;
  while ((match = mountRegex.exec(appSource)) !== null) {
    appMounts.push(match[1]);
  }
  assert.deepStrictEqual(
    appMounts.sort(),
    ROUTER_MOUNTS.map((m) => m.prefix).sort(),
    "app.ts router mounts must match ROUTER_MOUNTS in test",
  );

  const registered = collectRegisteredEndpoints();
  const documented = collectDocumentedEndpoints(openApiSpec);

  const registeredSet = new Set(registered);
  const documentedSet = new Set(documented);

  const missingFromDocs = registered.filter((ep) => !documentedSet.has(ep));
  const extraInDocs = documented.filter((ep) => !registeredSet.has(ep));

  assert.deepStrictEqual(missingFromDocs, [], "Missing registered endpoints in OpenAPI spec");
  assert.deepStrictEqual(extraInDocs, [], "Extra documented endpoints not found in Express routers");
  assert.equal(registered.length, 79, "Expected 79 registered Express endpoints");
  assert.equal(documented.length, 79, "Expected 79 documented OpenAPI endpoints");
});

test("All OpenAPI operations have unique operationIds, summaries, valid tags, 2xx responses, path params, and security", () => {
  const definedTags = new Set((openApiSpec.tags || []).map((t) => t.name));
  const operationIds = new Set();

  const publicEndpoints = new Set([
    "POST /auth/register",
    "POST /auth/login",
    "POST /auth/logout",
    "POST /auth/forgot-password",
    "POST /auth/reset-password",
  ]);
  const cookieAuthEndpoints = new Set(["POST /auth/refresh-token"]);

  for (const [docPath, pathItem] of Object.entries(openApiSpec.paths || {})) {
    if (!pathItem) continue;
    const pathParams = (pathItem.parameters || []).map((p) =>
      resolveParameter(p, openApiSpec),
    );
    const templateParams = [...docPath.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);

    for (const method of HTTP_METHODS) {
      const op = pathItem[method];
      if (!op) continue;
      const label = `${method.toUpperCase()} ${docPath}`;

      assert.ok(op.operationId && typeof op.operationId === "string", `${label} missing operationId`);
      assert.ok(!operationIds.has(op.operationId), `Duplicate operationId: ${op.operationId}`);
      operationIds.add(op.operationId);

      assert.ok(op.summary && typeof op.summary === "string", `${label} missing summary`);
      assert.ok(Array.isArray(op.tags) && op.tags.length > 0, `${label} missing tags`);
      for (const tag of op.tags) {
        assert.ok(definedTags.has(tag), `${label} references undefined tag '${tag}'`);
      }

      const responseCodes = Object.keys(op.responses || {});
      assert.ok(
        responseCodes.some((code) => /^2\d\d$/.test(code)),
        `${label} must define at least one 2xx response`,
      );

      const opParams = (op.parameters || []).map((p) =>
        resolveParameter(p, openApiSpec),
      );
      const declaredPathParams = new Map(
        [...pathParams, ...opParams]
          .filter((p) => p && p.in === "path")
          .map((p) => [p.name, p]),
      );

      for (const paramName of templateParams) {
        const paramObj = declaredPathParams.get(paramName);
        assert.ok(paramObj, `${label} missing path parameter definition for '{${paramName}}'`);
        assert.equal(paramObj.required, true, `${label} path parameter '${paramName}' must have required: true`);
      }

      if (publicEndpoints.has(label)) {
        assert.deepStrictEqual(op.security, [], `${label} must be public (security: [])`);
      } else if (cookieAuthEndpoints.has(label)) {
        assert.deepStrictEqual(
          op.security,
          [{ RefreshTokenCookie: [] }],
          `${label} must declare RefreshTokenCookie security`,
        );
      } else {
        const effectiveSecurity = op.security ?? openApiSpec.security;
        assert.ok(
          Array.isArray(effectiveSecurity) &&
            effectiveSecurity.some((item) => "BearerAuth" in item),
          `${label} must require BearerAuth`,
        );
      }
    }
  }
});

test("Static backend/openapi.json artifact is synchronized with openApiSpec", () => {
  const jsonPath = path.resolve(__dirname, "../openapi.json");
  assert.ok(fs.existsSync(jsonPath), "backend/openapi.json must exist");
  const parsed = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  assert.deepStrictEqual(parsed, openApiSpec);
});

test("Swagger UI and /api-docs.json endpoints mount cleanly and serve 200 responses", async () => {
  const testApp = express();
  mountSwaggerDocs(testApp, "https://api.example.com");

  const server = http.createServer(testApp);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const specRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(specRes.status, 200);
    const specJson = await specRes.json();
    assert.equal(specJson.openapi, "3.0.3");
    assert.equal(Object.keys(specJson.paths).length, Object.keys(openApiSpec.paths).length);
    assert.deepStrictEqual(
      specJson.servers.map((s) => s.url),
      ["/", "https://api.example.com"],
    );

    const uiRes = await fetch(`${baseUrl}/api-docs/`);
    assert.equal(uiRes.status, 200);
    const uiHtml = await uiRes.text();
    assert.match(uiHtml, /swagger-ui/i);
    assert.match(uiHtml, /Facebook Clone API Docs/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Swagger server config prefers relative '/' with no hardcoded localhost and supports configured server URLs", async () => {
  assert.ok(Array.isArray(openApiSpec.servers) && openApiSpec.servers.length >= 1);
  assert.equal(openApiSpec.servers[0].url, "/");
  assert.ok(
    !openApiSpec.servers.some((s) => /localhost|127\.0\.0\.1/i.test(s.url)),
    "Default OpenAPI servers must not hardcode localhost",
  );

  const deployedSpec = buildOpenApiSpec("https://api.example.com/");
  assert.deepStrictEqual(
    deployedSpec.servers.map((s) => s.url),
    ["/", "https://api.example.com"],
  );
  const validatedDeployed = await SwaggerParser.validate(structuredClone(deployedSpec));
  assert.equal(validatedDeployed.openapi, "3.0.3");
});

test("Optional query filter and cursor parameters have no pre-filled example values and valid OAS 3.0.3 schemas", () => {
  const params = openApiSpec.components.parameters;
  for (const paramName of [
    "CursorQueryParam",
    "LegacyCursorQueryParam",
    "NotificationIsReadQueryParam",
    "ReactTypeQueryParam",
    "LimitQueryParam",
    "LegacyLimitQueryParam",
  ]) {
    const param = params[paramName];
    assert.ok(param, `Missing parameter ${paramName}`);
    assert.equal(param.example, undefined, `${paramName} must not define top-level example`);
    assert.equal(
      param.schema?.example,
      undefined,
      `${paramName}.schema must not define example (prevents Swagger Try-it-out prefill)`,
    );
  }

  const groupStatusSchema = params.GroupPostStatusQueryParam.schema;
  assert.equal(groupStatusSchema.$ref, undefined, "GroupPostStatusQueryParam.schema must not mix $ref with default");
  assert.equal(groupStatusSchema.default, "approved");
});
