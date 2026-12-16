import { z } from "zod";

export const updateNotificationSettingsSchema = z
  .object({
    inAppEnabled: z.boolean().optional(),
    comments: z.boolean().optional(),
    reacts: z.boolean().optional(),
    shares: z.boolean().optional(),
    friendRequests: z.boolean().optional(),
    groups: z.boolean().optional(),
    securityAlerts: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    error: "At least one notification setting must be provided",
  });
