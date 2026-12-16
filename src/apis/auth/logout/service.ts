import hashRefreshToken from "../../../utils/hash-refresh-token";
import LoginSessionRepository from "../../../Repositories/login-session.repository";

const loginSessionRepo = new LoginSessionRepository();

const logoutUser = async (refreshToken?: string) => {
  if (!refreshToken) {
    return;
  }

  const hashedRefreshToken = hashRefreshToken(refreshToken);
  const session = await loginSessionRepo.findByRefreshToken(hashedRefreshToken);

  if (!session || session.revokedAt) {
    return;
  }

  await loginSessionRepo.revokeSession(session.id);
};

export default logoutUser;
