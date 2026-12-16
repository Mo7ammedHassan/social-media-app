import LoginSessionRepository from "../../../Repositories/login-session.repository";

const loginSessionRepo = new LoginSessionRepository();

const logoutAllService = async (userId: number) => {
  await loginSessionRepo.revokeAllUserSessions(userId);
};

export default logoutAllService;
