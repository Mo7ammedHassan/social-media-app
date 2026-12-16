import { z } from "zod";

export const deleteAccountSchema = z.object({
  password: z
    .string()
    .trim()
    .min(1, { error: "Password is required to delete account" }),
});
