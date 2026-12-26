import express from "express";
import globalErrorHandler from "./middlewares/error-handling";
import cookieParser from "cookie-parser";
import authRouter from "./apis/auth/auth.router";
import environment from "./config/environment";
import postRouter from "./apis/posts/post.route";
import groupRouter from "./apis/group/router";
import friendRouter from "./apis/friend/router";
import userRouter from "./apis/user/user.router";
import notificationsRouter from "./apis/notifications/router";
import cors from "cors";
import helmet from "helmet";
import mountSwaggerDocs from "./docs/swagger";
import { globalRateLimiter } from "./middlewares/rate-limit";
import xssMiddleware from "./middlewares/xss";
const app = express();

app.disable("x-powered-by");

if (environment.TRUST_PROXY !== false) {
  app.set("trust proxy", environment.TRUST_PROXY);
}

app.use(
  helmet({
    // Disabled so Swagger UI (/api-docs) inline assets render cleanly on this JSON API
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

app.use(express.json({ limit: "100kb" }));

// app.use(express.urlencoded({ extended: true }));

const allowedCorsOrigins = new Set(environment.CORS_ORIGINS);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalizedOrigin = origin.trim().replace(/\/+$/, "");
      callback(null, allowedCorsOrigins.has(normalizedOrigin));
    },
    credentials: true,
  }),
);

app.use(cookieParser());

app.use(xssMiddleware);

app.use(globalRateLimiter);

app.use("/auth", authRouter);

app.use("/post", postRouter);

app.use("/group", groupRouter);

app.use("/friends", friendRouter);

app.use("/user", userRouter);
app.use("/notifications", notificationsRouter);
mountSwaggerDocs(app);
app.use(globalErrorHandler);

app.listen(environment.PORT, () => {
  console.log(`Server is running on port ${environment.PORT}`);
});
