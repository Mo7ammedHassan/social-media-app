import UserRepository from "../../../../Repositories/user.repository";
import AppError from "../../../../utils/app-error";

const userRepo = new UserRepository();

const updateAccountService = async (userId: number, name: string) => {
  const existingUser = await userRepo.findById(userId);
  if (!existingUser || existingUser.deletedAt) {
    throw new AppError("User not found", 404);
  }

  const updatedUser = await userRepo.updateAccountName(userId, name);
  if (!updatedUser) {
    throw new AppError("User not found", 404);
  }

  return updatedUser;
};

export default updateAccountService;
