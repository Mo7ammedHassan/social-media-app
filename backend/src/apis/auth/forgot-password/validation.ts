import z from "zod";
import { emailFieldSchema } from "../shared/validation";

export const forgotPasswordSchema = z.object({
  email: emailFieldSchema,
});
