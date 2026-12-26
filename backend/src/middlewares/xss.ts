import { FilterXSS } from "xss";
import { Request, Response, NextFunction } from "express";

const sanitizer = new FilterXSS({
  whiteList: {},
  stripIgnoreTagBody: ["script", "style"],
});

// Never mutate credentials, tokens, or verification codes
const SKIP_KEYS = new Set([
  "password",
  "confirmpassword",
  "oldpassword",
  "newpassword",
  "currentpassword",
  "token",
  "refreshtoken",
  "code",
]);

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

export const sanitizeValue = (
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
): unknown => {
  if (typeof value === "string") {
    return sanitizer.process(value);
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) return value;
    seen.add(value);
    for (let i = 0; i < value.length; i++) {
      value[i] = sanitizeValue(value[i], seen);
    }
    return value;
  }

  if (isPlainObject(value)) {
    if (seen.has(value)) return value;
    seen.add(value);
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        delete value[key];
        continue;
      }
      if (SKIP_KEYS.has(key.toLowerCase())) {
        continue;
      }
      value[key] = sanitizeValue(value[key], seen);
    }
    return value;
  }

  return value;
};

const xssMiddleware = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body) {
    sanitizeValue(req.body);
  }

  // Express 5 defines req.query as a read-only getter that returns a fresh object each read
  if (req.query) {
    const sanitizedQuery = sanitizeValue(req.query);
    Object.defineProperty(req, "query", {
      value: sanitizedQuery,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  }

  if (req.params) {
    sanitizeValue(req.params);
  }

  next();
};

export default xssMiddleware;
