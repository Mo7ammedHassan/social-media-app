import prisma from "../config/prisma-client.config";

class LoginSessionRepository {
  async create(data: {
    refreshToken: string;
    expireAt: Date;
    userId: number;
  }) {
    return await prisma.loginSession.create({
      data: {
        refreshToken: data.refreshToken,
        expireAt: data.expireAt,
        userId: data.userId,
      },
    });
  }

    async findByRefreshToken(refreshToken: string) {
      return await prisma.loginSession.findUnique({
        where: { refreshToken },
      });
    }

  async deleteByToken(refreshToken: string) {
    return await prisma.loginSession.deleteMany({
      where: { refreshToken },
    });
  }


  async revokeSession(id: number) {
    return await prisma.loginSession.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllUserSessions(userId: number) {
    return await prisma.loginSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async rotateSession(data: {
    oldSessionId: number;
    userId: number;
    newHashedRefreshToken: string;
    expireAt: Date;
  }) {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const revoked = await tx.loginSession.updateMany({
        where: {
          id: data.oldSessionId,
          userId: data.userId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      if (revoked.count === 0) {
        // Concurrent rotation or reuse detected: revoke every active session for safety.
        await tx.loginSession.updateMany({
          where: { userId: data.userId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { rotated: false as const };
      }

      const session = await tx.loginSession.create({
        data: {
          refreshToken: data.newHashedRefreshToken,
          expireAt: data.expireAt,
          userId: data.userId,
        },
      });

      return { rotated: true as const, session };
    });
  }
}
export default LoginSessionRepository;