import z from "zod";

const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const passwordRegex =
  /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).{8,}$/;

const isValidCalendarDate = (dobString: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobString)) return false;

  const [year, month, day] = dobString.split("-").map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
};

const isAtLeastTenYearsOld = (dobString: string): boolean => {
  const [year, month, day] = dobString.split("-").map(Number);
  const today = new Date();

  let age = today.getFullYear() - year;
  const monthDiff = today.getMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age--;
  }

  return age >= 10;
};

const dobFieldSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, {
    error: "Invalid date format. Please use YYYY-MM-DD",
  })
  .refine(isAtLeastTenYearsOld, {
    error: "sorry, you must be at least 10 years old to register",
  });

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: "Name is required" })
      .max(100, { error: "Name must not exceed 100 characters" }),

    email: z
      .string()
      .trim()
      .min(1)
      .toLowerCase()
      .regex(emailRegex, { error: "email not valid" }),

    password: z
      .string()
      .trim()
      .min(8, { error: "Password must be at least 8 characters long" })
      .regex(passwordRegex, {
        error:
          "Password must be at least 8 characters long and contain at least one letter, one number, and one special character",
      }),

    confirmPassword: z
      .string()
      .trim()
      .min(8, { error: "Password must be at least 8 characters long" }),

    dateOfBirth: dobFieldSchema.optional(),
    dbo: dobFieldSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match",
      });
    }

    if (!data.dateOfBirth && !data.dbo) {
      ctx.addIssue({
        code: "custom",
        path: ["dateOfBirth"],
        message: "Date of birth is required",
      });
    }
  })
  .transform(({ dbo, dateOfBirth, ...rest }) => ({
    ...rest,
    dateOfBirth: (dateOfBirth ?? dbo)!,
  }));
