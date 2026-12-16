import crypto from "crypto";
import jwt from "jsonwebtoken";

const generateToken = (
  id: number,
  secretKey: string,
  JWT_EXPIRES: string,
): string => {
  return jwt.sign({ id }, secretKey as string, {
    expiresIn: JWT_EXPIRES as jwt.SignOptions["expiresIn"],
    jwtid: crypto.randomUUID(),
  });
};

export default generateToken;