import { z } from "zod";

const optionalBooleanField = z.preprocess((value) => {
  if (value === undefined || value === "") return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return value;
}, z.boolean().optional());

export const updateGroupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: "Group name cannot be empty" })
      .max(100, { error: "Group name must not exceed 100 characters" })
      .optional(),
    description: z
      .string()
      .trim()
      .max(1000, { error: "Description must not exceed 1000 characters" })
      .nullable()
      .optional(),
    rules: z
      .string()
      .trim()
      .max(2000, { error: "Rules must not exceed 2000 characters" })
      .nullable()
      .optional(),
    isOpen: optionalBooleanField,
    isPrivate: optionalBooleanField,
    canAnyOneWritePost: optionalBooleanField,
    removeCover: optionalBooleanField,
  })
  .strict();
