import z from "zod";
import { otpCodeSchema } from "../shared/validation";

export const verifyEmailSchema = z.object({
  code: otpCodeSchema,
});
