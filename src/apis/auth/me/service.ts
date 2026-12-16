import UserRepository from "../../../Repositories/user.repository";
import AppError from "../../../utils/app-error";

const userRepo = new UserRepository();

const getMeService = async (userId: number) => {
  const user = await userRepo.findAccountSummaryById(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }

  return user;
};

export default getMeService;
