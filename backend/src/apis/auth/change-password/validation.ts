import z from "zod";
import { strongPasswordSchema } from "../shared/validation";

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .trim()
      .min(1, { error: "Current password is required" }),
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

    if (data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "New password must be different from current password",
      });
    }
  });
