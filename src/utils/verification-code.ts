import crypto from "crypto";

export const VERIFICATION_CODE_TYPES = {
  EMAIL_VERIFICATION: "emailVerification",
  PASSWORD_RESET: "passwordReset",
} as const;

export type VerificationCodeType =
  (typeof VERIFICATION_CODE_TYPES)[keyof typeof VERIFICATION_CODE_TYPES];

/** Generates a cryptographically secure 6-digit numeric verification code. */
export const generateVerificationCode = (): string => {
  return crypto.randomInt(100000, 1000000).toString();
};

/** Computes a SHA-256 hex digest so plaintext OTP codes are never stored in the database. */
export const hashVerificationCode = (code: string): string => {
  return crypto.createHash("sha256").update(code).digest("hex");
};
