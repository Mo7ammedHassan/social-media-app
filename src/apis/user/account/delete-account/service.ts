import bcrypt from "bcrypt";
import UserRepository from "../../../../Repositories/user.repository";
import AppError from "../../../../utils/app-error";

const userRepo = new UserRepository();

const deleteAccountService = async (userId: number, password: string) => {
  const user = await userRepo.findById(userId);
  if (!user || user.deletedAt) {
    throw new AppError("User not found", 404);
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new AppError("Invalid password", 400);
  }

  const deleted = await userRepo.softDeleteAccountAndRevokeSessions(userId);
  if (!deleted) {
    throw new AppError("User not found", 404);
  }
};

export default deleteAccountService;
