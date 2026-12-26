# Social Media App — Backend

A Facebook-inspired social media **REST & real-time SSE backend** built with **Node.js**, **Express 5**, **TypeScript**, **Prisma 7**, and **PostgreSQL**.

It covers **79 API endpoints** across authentication, profiles, friendships, posts/shares/comments/reactions, groups with moderation rules, and real-time notifications—with a focus on privacy/visibility enforcement, transactional counter integrity, and load-tested baseline performance.

## Links & API Documentation

- **Repository:** https://github.com/Mo7ammedHassan/social-media-app
- **Swagger UI (Live Demo — temporary Cloudflare Tunnel):** https://grammar-chargers-installing-bugs.trycloudflare.com/api-docs/
- **OpenAPI JSON:** https://grammar-chargers-installing-bugs.trycloudflare.com/api-docs.json
- **Local Swagger UI:** `http://localhost:5000/api-docs/`

> Note: The `trycloudflare.com` URL is a temporary quick tunnel running while the host machine is online; remove or replace it once deployed permanently.

---

## Features & API Domains (79 Endpoints)

| Domain | Endpoints | Highlights |
| :--- | :---: | :--- |
| **Auth & Account** (`/auth`) | 11 | Register/login (`bcrypt`), JWT access + rotating `httpOnly` refresh tokens with reuse detection, logout / logout-all, forgot/reset password & email verification (`nodemailer`), change password, `GET /auth/me` |
| **User & Profile** (`/user`) | 10 | Profile read/update, avatar & cover upload/removal (`multer`), username lookup, user search, account update & soft delete |
| **Friends** (`/friends`) | 9 | Friend requests, accept/reject/cancel, unfriend, friends & pending lists |
| **Posts, Comments, Reacts & Saved** (`/post`) | 23 | Create/edit/soft-delete posts with images, privacy-aware feed & user timeline (cursor pagination), nested post sharing, comments & replies, 6 reaction types with atomic counters, saved posts |
| **Groups & Moderation** (`/group`) | 18 | Create/update groups, public/private visibility, join requests & approval, member roles, ownership transfer, remove/leave members, group post moderation (`pending`/`approved`/`rejected`), search & my-groups |
| **Notifications & SSE** (`/notifications`) | 8 | Real-time notification stream via Server-Sent Events (`GET /notifications/stream`), list/read/delete, per-category notification settings & reset |

### Core Engineering Highlights
- **Privacy & Visibility Enforcement**: Centralized authorization rules control who can view or share posts across personal profiles, friendships, and public/private groups (`backend/src/apis/posts/can-view-post.ts`, `backend/src/apis/posts/feed/filter-feed.ts`).
- **Transactional Concurrency Integrity**: Reactions, comments, shares, and group membership transitions run inside Prisma `$transaction` blocks to keep denormalized counters consistent under concurrent writes.
- **Security Controls**: `bcrypt` password hashing, refresh token hashing + rotation + reuse detection, Zod v4 request validation, soft-delete and blocked-account checks in auth middleware, and safe error handling.

---

## Architecture

The backend follows a **Vertical Slice Architecture** paired with the **Repository Pattern**:

```text
backend/
├── prisma/                 # PostgreSQL schema (Prisma 7)
├── src/
│   ├── apis/               # Feature domains organized by use-case slice
│   │   ├── auth/           # Each slice holds controller.ts, service.ts, optional validation.ts/types.ts
│   │   ├── friend/
│   │   ├── group/
│   │   ├── notifications/
│   │   ├── posts/
│   │   └── user/
│   ├── Repositories/       # All Prisma queries & $transaction blocks
│   ├── config/             # Environment config & PrismaPg client
│   ├── middlewares/        # Auth, Zod validation, Multer uploads, error handler
│   ├── enums/              # Shared domain enums
│   ├── options/            # Cookie options
│   ├── utils/              # Tokens, hashing, mailer, image helpers, AppError
│   └── app.ts              # Express 5 entry point
├── tests/                  # 16 Node.js test suites
├── performance-report.md   # Full baseline stress benchmark report
└── security-fixes-critical.md
```

---

## Baseline Performance Benchmarks

Measured locally **before optimization** using [`autocannon`](https://www.npmjs.com/package/autocannon) and a custom Node.js keep-alive harness for Spike/SSE tests.

> **Test Environment:** Single Node.js `v24.2.0` process (`tsx`), default `pg.Pool` (`max: 10`), zero caching, isolated local PostgreSQL 18 dataset (`localhost:5432`).  
> Full methodology and stage-by-stage tables are in [`backend/performance-report.md`](backend/performance-report.md).

| Endpoint | Scenario | Result | Errors |
| :--- | :--- | :--- | :---: |
| `GET /auth/me` | Peak read stress (200–600 conns) | **765.1 req/s** peak (**759.4 req/s** at 600 conns) | `0` |
| `GET /post/feed?limit=10` | Friends + groups + privacy + cursor pagination | **287.5 req/s** peak (`p50 = 174 ms` at 50 conns, `335 ms` at 100 conns, **250.0 req/s** at 400 conns) | `0` |
| `POST /post/create-without-image` | Write throughput (100 conns) | **528.7 req/s** (`p50 = 185 ms`) | `0` |
| `POST /post/:id/comments` | 50 concurrent writers on the **same post** | **221.5 req/s** — `commentCount` matched DB **100%** (`1,379 === 1,379`) | `0` |
| `POST /post/:id/reacts` | 50 concurrent toggles (20 users, 1 post) | 6-counter sum matched DB **100%** (`1 === 1`, `409 Conflict` guard) | `0` crashes |
| `GET /notifications/stream` | Concurrent live SSE streams | **250 / 250** connected in **372.2 ms** | `0` |
| `POST /auth/login` | CPU-bound `bcrypt` auth (25 conns) | **70.3 req/s** | `0` |
| Spike Test (`20 → 300 → 20` VUs) | `/auth/me` & `/post/feed` | Recovered immediately (`p95 = 39.9 ms` on `/auth/me`) | `0` |

---

## Getting Started

### Prerequisites
- Node.js `v20+` (tested on `v24.2.0`)
- PostgreSQL `15+` (tested on `18`)

### Installation

```bash
git clone https://github.com/Mo7ammedHassan/social-media-app.git
cd social-media-app/backend
npm install
```

### Environment Variables

Create `backend/.env` with your local values:

```env
PORT=5000
MODE_ENV=dev
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/social_media_app
JWT_TOKEN_SECRET_KEY=your_access_token_secret
JWT_TOKEN_EXPIRES_IN=15m
JWT_TOKEN_EXPIRES_IN_MS=900000
JWT_REFRESH_SECRET_KEY=your_refresh_token_secret
JWT_REFRESH_TOKEN_EXPIRES_IN=15d
JWT_REFRESH_TOKEN_EXPIRES_IN_MS=1296000000
BCRYPT_SALT=10

# Optional — email verification & password reset
EMAIL_HOST=
EMAIL_PORT=587
EMAIL_USER=
EMAIL_PASSWORD=
EMAIL_FROM=

# Optional — CORS / cookie / proxy overrides
CORS_ORIGINS=http://localhost:5173
COOKIE_SAME_SITE=strict
TRUST_PROXY=false
```

### Database Setup & Run

```bash
# Push Prisma schema & generate client (run inside backend/)
npx prisma db push
npx prisma generate

# Start development server
npm run dev

# Type-check & generate Prisma client
npm run build
```

### Running Tests

The repository includes 16 Node.js test suites under `backend/tests/`:

```bash
cd backend
node --test tests/*.test.cjs
```

---

## Roadmap

- **Performance Optimization — Stage 1 (Single Process / Code & DB)**: Configurable `DB_POOL_MAX`, slim `authenticate` query + short-TTL cache with invalidation, missing composite indexes, reduced feed over-fetching, response compression (excluding SSE), rate limiting, and compiled `tsc` build.
- **Performance Optimization — Stage 2 (Multi-Core Scaling)**: Node.js cluster benchmark, `UV_THREADPOOL_SIZE` tuning, and Redis-backed caching + Pub/Sub for multi-worker SSE.
- **Frontend**: Upcoming client application (`frontend/`).
