import type { Prisma } from "../../generated/prisma/client";
import prisma from "../config/prisma-client.config";
import ReactType, {
  isValidReactType,
  reactCountFieldMap,
} from "../enums/react-type";
import AppError from "../utils/app-error";
import { PostStatus, publicAuthorSelect } from "./post.repository";

export const reactUserInclude = {
  user: { select: publicAuthorSelect },
} as const;

export const postReactCountsSelect = {
  loveCount: true,
  hahaCount: true,
  eggCount: true,
  wowCount: true,
  sadCount: true,
  angryCount: true,
} as const;

export type ReactAction = "added" | "updated" | "removed";

class ConcurrentReactConflictError extends Error {
  constructor() {
    super("Concurrent reaction conflict");
  }
}

const assertPostAvailableInTx = async (
  tx: Prisma.TransactionClient,
  postId: number,
) => {
  const post = await tx.post.findUnique({
    where: { id: postId },
    select: { deletedAt: true, status: true },
  });

  if (!post || post.deletedAt || post.status !== PostStatus.approved) {
    throw new AppError("Post not found or not available for reactions", 404);
  }
};

const deleteReactAndDecrementInTx = async (
  tx: Prisma.TransactionClient,
  existing: { id: number; reactType: string },
  postId: number,
  userId: number,
) => {
  const deleted = await tx.react.deleteMany({
    where: {
      id: existing.id,
      postId,
      userId,
      reactType: existing.reactType,
    },
  });

  if (deleted.count === 0) {
    throw new ConcurrentReactConflictError();
  }

  await assertPostAvailableInTx(tx, postId);

  if (isValidReactType(existing.reactType)) {
    const oldField = reactCountFieldMap[existing.reactType];
    await tx.post.updateMany({
      where: {
        id: postId,
        [oldField]: { gt: 0 },
      },
      data: {
        [oldField]: { decrement: 1 },
      },
    });
  }

  return await tx.post.findUnique({
    where: { id: postId },
    select: postReactCountsSelect,
  });
};

export class ReactRepository {
  /**
   * Atomically toggles a user's reaction on a post (add, switch, or remove)
   * while keeping denormalized Post reaction counters in sync.
   * Retries once on P2002 or concurrent row-state conflict.
   */
  async toggleReact(data: {
    postId: number;
    userId: number;
    reactType: ReactType;
  }) {
    const newField = reactCountFieldMap[data.reactType];
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
          const existing = await tx.react.findUnique({
            where: {
              postId_userId: {
                postId: data.postId,
                userId: data.userId,
              },
            },
          });

          // Case 1: Add new reaction
          if (!existing) {
            const postUpdated = await tx.post.updateMany({
              where: {
                id: data.postId,
                deletedAt: null,
                status: PostStatus.approved,
              },
              data: {
                [newField]: { increment: 1 },
              },
            });

            if (postUpdated.count === 0) {
              throw new AppError(
                "Post not found or not available for reactions",
                404,
              );
            }

            const created = await tx.react.create({
              data: {
                postId: data.postId,
                userId: data.userId,
                reactType: data.reactType,
              },
            });

            const counts = await tx.post.findUnique({
              where: { id: data.postId },
              select: postReactCountsSelect,
            });

            return {
              action: "added" as ReactAction,
              react: created,
              counts,
            };
          }

          // Case 2: Toggle off (remove existing identical reaction)
          if (existing.reactType === data.reactType) {
            const counts = await deleteReactAndDecrementInTx(
              tx,
              existing,
              data.postId,
              data.userId,
            );

            return {
              action: "removed" as ReactAction,
              react: null,
              counts,
            };
          }

          // Case 3: Switch reaction type
          const updated = await tx.react.updateMany({
            where: {
              id: existing.id,
              postId: data.postId,
              userId: data.userId,
              reactType: existing.reactType,
            },
            data: {
              reactType: data.reactType,
            },
          });

          if (updated.count === 0) {
            throw new ConcurrentReactConflictError();
          }

          await assertPostAvailableInTx(tx, data.postId);

          if (isValidReactType(existing.reactType)) {
            const oldField = reactCountFieldMap[existing.reactType];
            await tx.post.updateMany({
              where: {
                id: data.postId,
                [oldField]: { gt: 0 },
              },
              data: {
                [oldField]: { decrement: 1 },
              },
            });
          }

          await tx.post.update({
            where: { id: data.postId },
            data: {
              [newField]: { increment: 1 },
            },
          });

          const [updatedReact, counts] = await Promise.all([
            tx.react.findUnique({
              where: { id: existing.id },
            }),
            tx.post.findUnique({
              where: { id: data.postId },
              select: postReactCountsSelect,
            }),
          ]);

          return {
            action: "updated" as ReactAction,
            react: updatedReact,
            counts,
          };
        });
      } catch (error) {
        const isP2002 = (error as { code?: string })?.code === "P2002";
        const isConflict = error instanceof ConcurrentReactConflictError;

        if ((isP2002 || isConflict) && attempt < maxAttempts) {
          continue;
        }
        if (isConflict) {
          throw new AppError(
            "Concurrent reaction update conflict, please retry",
            409,
          );
        }
        throw error;
      }
    }

    throw new AppError("Unable to toggle reaction", 500);
  }

  /**
   * Idempotently removes the current user's reaction from a post and decrements
   * the corresponding Post counter atomically inside a transaction.
   */
  async removeReact(data: { postId: number; userId: number }) {
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
          const existing = await tx.react.findUnique({
            where: {
              postId_userId: {
                postId: data.postId,
                userId: data.userId,
              },
            },
          });

          if (!existing) {
            await assertPostAvailableInTx(tx, data.postId);
            const counts = await tx.post.findUnique({
              where: { id: data.postId },
              select: postReactCountsSelect,
            });
            return { removed: false, counts };
          }

          const counts = await deleteReactAndDecrementInTx(
            tx,
            existing,
            data.postId,
            data.userId,
          );
          return { removed: true, counts };
        });
      } catch (error) {
        if (error instanceof ConcurrentReactConflictError) {
          if (attempt < maxAttempts) {
            continue;
          }
          throw new AppError(
            "Concurrent reaction update conflict, please retry",
            409,
          );
        }
        throw error;
      }
    }

    throw new AppError("Unable to remove reaction", 500);
  }

  /**
   * Lists reactions on a post with optional reactType filter, keyset cursor pagination,
   * summary counts, and the current user's reaction.
   */
  async listByPost(data: {
    postId: number;
    currentUserId: number;
    reactType?: ReactType;
    limit: number;
    cursor?: number;
  }) {
    const baseWhere: Prisma.ReactWhereInput = {
      postId: data.postId,
      ...(data.reactType ? { reactType: data.reactType } : {}),
    };

    if (data.cursor !== undefined) {
      const cursorReact = await prisma.react.findFirst({
        where: {
          ...baseWhere,
          id: data.cursor,
        },
        select: { id: true },
      });

      if (!cursorReact) {
        return null;
      }
    }

    const [items, counts, myReaction] = await Promise.all([
      prisma.react.findMany({
        where: {
          ...baseWhere,
          ...(data.cursor !== undefined ? { id: { lt: data.cursor } } : {}),
        },
        orderBy: { id: "desc" },
        take: data.limit + 1,
        include: reactUserInclude,
      }),
      prisma.post.findUnique({
        where: { id: data.postId },
        select: postReactCountsSelect,
      }),
      prisma.react.findUnique({
        where: {
          postId_userId: {
            postId: data.postId,
            userId: data.currentUserId,
          },
        },
        select: {
          id: true,
          reactType: true,
        },
      }),
    ]);

    const hasMore = items.length > data.limit;
    const reacts = hasMore ? items.slice(0, data.limit) : items;
    const nextCursor = hasMore ? reacts[reacts.length - 1].id : null;

    return {
      reacts,
      counts,
      myReaction,
      nextCursor,
      hasMore,
    };
  }
}

export default ReactRepository;
