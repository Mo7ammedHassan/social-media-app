import z from "zod";

export const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export const passwordRegex =
  /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).{8,}$/;

export const emailFieldSchema = z
  .string()
  .trim()
  .min(1, { error: "Email is required" })
  .toLowerCase()
  .regex(emailRegex, { error: "email not valid" });

export const strongPasswordSchema = z
  .string()
  .trim()
  .min(8, { error: "Password must be at least 8 characters long" })
  .regex(passwordRegex, {
    error:
      "Password must be at least 8 characters long and contain at least one letter, one number, and one special character",
  });

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, { error: "Verification code must be a 6-digit number" });
