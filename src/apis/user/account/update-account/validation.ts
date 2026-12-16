import { z } from "zod";

export const updateAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Name is required" })
    .max(100, { error: "Name must not exceed 100 characters" }),
});
