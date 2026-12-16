import { z } from "zod";

const isValidDateInput = (value: string): boolean => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    return (
      utcDate.getUTCFullYear() === year &&
      utcDate.getUTCMonth() === month - 1 &&
      utcDate.getUTCDate() === day
    );
  }

  return !Number.isNaN(Date.parse(value));
};

const toUtcDate = (value: string): Date => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }
  return new Date(value);
};

const isAtLeastTenYearsOld = (dob: Date): boolean => {
  const today = new Date();
  let age = today.getFullYear() - dob.getUTCFullYear();
  const monthDiff = today.getMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getUTCDate())) {
    age--;
  }
  return age >= 10;
};

export const updateProfileSchema = z
  .object({
    bio: z
      .string()
      .trim()
      .max(160, { error: "Bio must not exceed 160 characters" })
      .nullable()
      .optional(),

    gender: z
      .enum(["male", "female"], {
        error: "Gender must be either male or female",
      })
      .nullable()
      .optional(),

    dateOfBirth: z
      .string()
      .trim()
      .refine(isValidDateInput, {
        error: "Invalid date format. Please use YYYY-MM-DD or ISO date string",
      })
      .transform(toUtcDate)
      .refine(isAtLeastTenYearsOld, {
        error: "User must be at least 10 years old",
      })
      .optional(),

    city: z.string().trim().max(100).nullable().optional(),
    country: z.string().trim().max(100).nullable().optional(),
    school: z.string().trim().max(150).nullable().optional(),
    education: z.string().trim().max(150).nullable().optional(),
    work: z.string().trim().max(150).nullable().optional(),

    isPrivate: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    error: "At least one field must be provided to update",
  });
