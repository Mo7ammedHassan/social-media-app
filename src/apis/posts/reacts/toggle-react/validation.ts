import { z } from "zod";
import ReactType from "../../../../enums/react-type";

export const toggleReactSchema = z.preprocess(
  (value) => (value === undefined ? {} : value),
  z
    .object({
      reactType: z.enum(Object.values(ReactType) as [ReactType, ...ReactType[]]),
    })
    .strict(),
);
