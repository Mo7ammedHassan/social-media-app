require("ts-node").register({ files: true });

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { afterEach, test } = require("node:test");
const express = require("express");

// Stub Prisma client classes so error-handling.ts loads cleanly under ts-node CJS
const prismaClientPath = require.resolve("../generated/prisma/client");
require.cache[prismaClientPath] = {
  exports: {
    __esModule: true,
    Prisma: {
      PrismaClientKnownRequestError: class extends Error {},
      PrismaClientValidationError: class extends Error {},
      PrismaClientInitializationError: class extends Error {},
    },
  },
};

const upload = require("../src/middlewares/storage-multer").default;
const globalErrorHandler = require("../src/middlewares/error-handling").default;
const { MAX_IMAGE_BYTES } = require("../src/utils/image-upload");

const uploadsDir = path.resolve(__dirname, "../uploads");
const createdFiles = [];

afterEach(() => {
  while (createdFiles.length > 0) {
    const filePath = createdFiles.pop();
    if (filePath && fs.existsSync(filePath)) {
      fs.rmSync(filePath, { force: true });
    }
  }
});

const startApp = (configure) =>
  new Promise((resolve) => {
    const app = express();
    configure(app);
    app.use(globalErrorHandler);
    const server = app.listen(0, () => resolve(server));
  });

test("multer accepts valid image and saves with safe UUID filename ignoring traversal name", async () => {
  const server = await startApp((app) => {
    app.post("/upload", upload.single("image"), (req, res) => {
      if (req.file?.path) createdFiles.push(req.file.path);
      res.status(201).json({
        filename: req.file?.filename,
        destination: req.file?.destination,
      });
    });
  });

  try {
    const port = server.address().port;
    const form = new FormData();
    form.append(
      "image",
      new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }),
      "../../evil<script>.png",
    );

    const res = await fetch(`http://127.0.0.1:${port}/upload`, {
      method: "POST",
      body: form,
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(path.resolve(body.destination), path.resolve(uploadsDir));
    assert.match(body.filename, /^\d+-[0-9a-f-]{36}\.png$/);
    assert.equal(body.filename.includes("evil"), false);
    assert.equal(body.filename.includes(".."), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("multer rejects SVG, HTML, and spoofed script extensions with 400", async () => {
  const beforeFiles = new Set(fs.readdirSync(uploadsDir));
  const server = await startApp((app) => {
    app.post("/upload", upload.single("image"), (req, res) => {
      if (req.file?.path) createdFiles.push(req.file.path);
      res.status(201).json({ ok: true });
    });
  });

  try {
    const port = server.address().port;
    const badCases = [
      { name: "xss.svg", mime: "image/svg+xml", data: "<svg onload=alert(1)>" },
      { name: "page.html", mime: "text/html", data: "<script>alert(1)</script>" },
      { name: "shell.php", mime: "image/jpeg", data: "<?php echo 1; ?>" },
      { name: "malware.exe", mime: "image/png", data: "MZ" },
    ];

    for (const item of badCases) {
      const form = new FormData();
      form.append(
        "image",
        new Blob([item.data], { type: item.mime }),
        item.name,
      );
      const res = await fetch(`http://127.0.0.1:${port}/upload`, {
        method: "POST",
        body: form,
      });
      assert.equal(res.status, 400, `Expected 400 for ${item.name}`);
    }

    const afterFiles = fs.readdirSync(uploadsDir);
    const leaked = afterFiles.filter((f) => !beforeFiles.has(f));
    assert.deepEqual(leaked, []);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("multer rejects files larger than 5MB and cleans up disk", async () => {
  const beforeFiles = new Set(fs.readdirSync(uploadsDir));
  const prevMode = process.env.MODE_ENV;
  process.env.MODE_ENV = "production";

  const server = await startApp((app) => {
    app.post("/upload", upload.single("image"), (req, res) => {
      if (req.file?.path) createdFiles.push(req.file.path);
      res.status(201).json({ ok: true });
    });
  });

  try {
    const port = server.address().port;
    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 1024, 0x41);
    const form = new FormData();
    form.append("image", new Blob([oversized], { type: "image/jpeg" }), "big.jpg");

    const res = await fetch(`http://127.0.0.1:${port}/upload`, {
      method: "POST",
      body: form,
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.message, "Image size must not exceed 5MB.");

    const afterFiles = fs.readdirSync(uploadsDir);
    const leaked = afterFiles.filter((f) => !beforeFiles.has(f));
    assert.deepEqual(leaked, []);
  } finally {
    process.env.MODE_ENV = prevMode;
    await new Promise((resolve) => server.close(resolve));
  }
});

test("multer rejects more than allowed file count with 400", async () => {
  const prevMode = process.env.MODE_ENV;
  process.env.MODE_ENV = "production";

  const server = await startApp((app) => {
    app.post("/upload", upload.array("images", 2), (req, res) => {
      for (const f of req.files || []) createdFiles.push(f.path);
      res.status(201).json({ ok: true });
    });
  });

  try {
    const port = server.address().port;
    const form = new FormData();
    for (let i = 0; i < 3; i++) {
      form.append(
        "images",
        new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }),
        `pic${i}.png`,
      );
    }

    const res = await fetch(`http://127.0.0.1:${port}/upload`, {
      method: "POST",
      body: form,
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.status, "fail");
  } finally {
    process.env.MODE_ENV = prevMode;
    await new Promise((resolve) => server.close(resolve));
  }
});
