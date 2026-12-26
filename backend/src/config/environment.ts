import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const requireEnv = (name: string): string => {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value;
};

const PORT = process.env.PORT || 5000;
const ModeEnv = process.env.MODE_ENV || "production";
const DATABASE_URL = process.env.DATABASE_URL || "";
const BCRYPT_SALT=process.env.BCRYPT_SALT || 10;
const JWT_TOKEN_SECRET_KEY = requireEnv("JWT_TOKEN_SECRET_KEY");
const JWT_TOKEN_EXPIRES_IN=process.env.JWT_TOKEN_EXPIRES_IN||"15m"
const JWT_TOKEN_EXPIRES_IN_MS=process.env.JWT_TOKEN_EXPIRES_IN_MS||900000
const JWT_REFRESH_SECRET_KEY = requireEnv("JWT_REFRESH_SECRET_KEY");
const JWT_REFRESH_TOKEN_EXPIRES_IN=process.env.JWT_REFRESH_TOKEN_EXPIRES_IN||"15d"
const JWT_REFRESH_TOKEN_EXPIRES_IN_MS=process.env.JWT_REFRESH_TOKEN_EXPIRES_IN_MS||1296000000
const RANDOM_BYTES_FOR_PUBLIC_ID=process.env.RANDOM_BYTES_FOR_PUBLIC_ID||16
const EMAIL_HOST = process.env.EMAIL_HOST?.trim() || "";
const EMAIL_PORT = Number(process.env.EMAIL_PORT) || 587;
const EMAIL_USER = process.env.EMAIL_USER?.trim() || "";
const EMAIL_PASSWORD = process.env.EMAIL_PASSWORD?.trim() || "";
const EMAIL_FROM = process.env.EMAIL_FROM?.trim() || EMAIL_USER;

const parseCorsOrigins = (raw?: string): string[] => {
    const origins = (raw || "")
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean);
    return origins.length > 0 ? origins : ["http://localhost:5173"];
};

const parseCookieSameSite = (raw?: string): "strict" | "lax" | "none" => {
    const normalized = raw?.trim().toLowerCase();
    if (normalized === "lax" || normalized === "none" || normalized === "strict") {
        return normalized;
    }
    return "strict";
};

const parseTrustProxy = (raw: string | undefined, modeEnv: string): boolean | number => {
    const normalized = raw?.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
    if (normalized && /^\d+$/.test(normalized)) {
        const hops = Number(normalized);
        if (Number.isInteger(hops) && hops > 0) return hops;
    }
    return modeEnv === "production" ? 1 : false;
};

const parseBoolean = (raw: string | undefined, defaultValue: boolean): boolean => {
    const normalized = raw?.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
    return defaultValue;
};

const parsePositiveInt = (raw: string | undefined, defaultValue: number): number => {
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : defaultValue;
};

const CORS_ORIGINS = parseCorsOrigins(process.env.CORS_ORIGINS);
const SWAGGER_SERVER_URL = (process.env.SWAGGER_SERVER_URL || process.env.API_BASE_URL || "")
    .trim()
    .replace(/\/+$/, "");
const COOKIE_SAME_SITE = parseCookieSameSite(process.env.COOKIE_SAME_SITE);
const TRUST_PROXY = parseTrustProxy(process.env.TRUST_PROXY, ModeEnv);
const RATE_LIMIT_ENABLED = parseBoolean(process.env.RATE_LIMIT_ENABLED, true);
const RATE_LIMIT_WINDOW_MS = parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000);
const RATE_LIMIT_MAX = parsePositiveInt(process.env.RATE_LIMIT_MAX, 300);
const AUTH_RATE_LIMIT_MAX = parsePositiveInt(process.env.AUTH_RATE_LIMIT_MAX, 20);

const environment={
    PORT,
    ModeEnv,
    DATABASE_URL,
    JWT_TOKEN_SECRET_KEY,
    BCRYPT_SALT,
    JWT_REFRESH_SECRET_KEY,
    JWT_TOKEN_EXPIRES_IN,
    JWT_REFRESH_TOKEN_EXPIRES_IN,
    JWT_TOKEN_EXPIRES_IN_MS,
    JWT_REFRESH_TOKEN_EXPIRES_IN_MS,
    RANDOM_BYTES_FOR_PUBLIC_ID,
    EMAIL_HOST,
    EMAIL_PORT,
    EMAIL_USER,
    EMAIL_PASSWORD,
    EMAIL_FROM,
    CORS_ORIGINS,
    SWAGGER_SERVER_URL,
    COOKIE_SAME_SITE,
    TRUST_PROXY,
    RATE_LIMIT_ENABLED,
    RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_MAX,
    AUTH_RATE_LIMIT_MAX,
}

export default environment