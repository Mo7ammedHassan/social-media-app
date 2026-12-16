import z from "zod";
import {
  emailFieldSchema,
  otpCodeSchema,
  strongPasswordSchema,
} from "../shared/validation";

export const resetPasswordSchema = z
  .object({
    email: emailFieldSchema,
    code: otpCodeSchema,
    newPassword: strongPasswordSchema,
    confirmNewPassword: z
      .string()
      .trim()
      .min(8, { error: "Password must be at least 8 characters long" }),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmNewPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmNewPassword"],
        message: "Passwords do not match",
      });
    }
  });
