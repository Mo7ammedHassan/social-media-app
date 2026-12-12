import type { Prisma } from "../../generated/prisma/client";
import prisma from "../config/prisma-client.config";
import AppError from "../utils/app-error";
import { PostStatus, publicAuthorSelect } from "./post.repository";

export const commentImageSelect = {
  id: true,
  publicId: true,
  fileName: true,
  filePath: true,
} as const;

export const commentInclude = {
  user: { select: publicAuthorSelect },
  image: { select: commentImageSelect },
} as const;

export interface CommentImageInput {
  publicId: string;
  fileName: string;
  filePath: string;
}

const commentOrderBy: Prisma.CommentOrderByWithRelationInput[] = [
  { createdAt: "asc" },
  { id: "asc" },
];

const buildAfterCursorWhere = (cursorComment: {
  id: number;
  createdAt: Date;
}): Prisma.CommentWhereInput => ({
  OR: [
    { createdAt: { gt: cursorComment.createdAt } },
    { createdAt: cursorComment.createdAt, id: { gt: cursorComment.id } },
  ],
});

const slicePaginatedComments = <T extends { id: number }>(
  items: T[],
  limit: number,
): { comments: T[]; nextCursor: number | null; hasMore: boolean } => {
  const hasMore = items.length > limit;
  const comments = hasMore ? items.slice(0, limit) : items;
  const nextCursor = hasMore ? comments[comments.length - 1].id : null;
  return { comments, nextCursor, hasMore };
};

export class CommentRepository {
  /**
   * Loads a single comment along with its optional image metadata.
   */
  async findByIdWithImage(commentId: number) {
    return await prisma.comment.findUnique({
      where: { id: commentId },
      include: {
        image: { select: commentImageSelect },
      },
    });
  }

  /**
   * Atomically verifies the post is approved and active, increments commentCount,
   * and creates the comment (with optional image) in one transaction.
   */
  async createCommentAndIncrementCount(data: {
    postId: number;
    userId: number;
    content: string;
    image?: CommentImageInput;
  }) {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.post.updateMany({
        where: {
          id: data.postId,
          deletedAt: null,
          status: PostStatus.approved,
        },
        data: {
          commentCount: { increment: 1 },
        },
      });

      if (updated.count === 0) {
        return null;
      }

      const createdImage = data.image
        ? await tx.image.create({
            data: {
              publicId: data.image.publicId,
              fileName: data.image.fileName,
              filePath: data.image.filePath,
            },
          })
        : null;

      return await tx.comment.create({
        data: {
          postId: data.postId,
          userId: data.userId,
          content: data.content,
          imageId: createdImage ? createdImage.id : null,
        },
        include: commentInclude,
      });
    });
  }

  private async listBucketZeroThenOne(
    postId: number,
    currentUserId: number,
    limit: number,
    afterCursorWhere?: Prisma.CommentWhereInput,
  ) {
    const myComments = await prisma.comment.findMany({
      where: {
        postId,
        userId: currentUserId,
        ...(afterCursorWhere ?? {}),
      },
      orderBy: commentOrderBy,
      take: limit + 1,
      include: commentInclude,
    });

    if (myComments.length > limit) {
      return slicePaginatedComments(myComments, limit);
    }

    const remaining = limit + 1 - myComments.length;
    const otherComments = await prisma.comment.findMany({
      where: {
        postId,
        userId: { not: currentUserId },
      },
      orderBy: commentOrderBy,
      take: remaining,
      include: commentInclude,
    });

    return slicePaginatedComments([...myComments, ...otherComments], limit);
  }

  /**
   * Lists comments on a post using two-bucket keyset cursor pagination:
   * Bucket 0 = currentUserId's comments (oldest first),
   * Bucket 1 = other users' comments (oldest first).
   */
  async listByPost(data: {
    postId: number;
    currentUserId: number;
    limit: number;
    cursor?: number;
  }) {
    if (data.cursor === undefined) {
      return await this.listBucketZeroThenOne(
        data.postId,
        data.currentUserId,
        data.limit,
      );
    }

    const cursorComment = await prisma.comment.findFirst({
      where: {
        id: data.cursor,
        postId: data.postId,
      },
      select: {
        id: true,
        userId: true,
        createdAt: true,
      },
    });

    if (!cursorComment) {
      return null;
    }

    if (cursorComment.userId === data.currentUserId) {
      return await this.listBucketZeroThenOne(
        data.postId,
        data.currentUserId,
        data.limit,
        buildAfterCursorWhere(cursorComment),
      );
    }

    const otherComments = await prisma.comment.findMany({
      where: {
        postId: data.postId,
        userId: { not: data.currentUserId },
        ...buildAfterCursorWhere(cursorComment),
      },
      orderBy: commentOrderBy,
      take: data.limit + 1,
      include: commentInclude,
    });

    return slicePaginatedComments(otherComments, data.limit);
  }

  /**
   * Atomically updates a comment's content and/or image, deleting any replaced or removed Image row.
   */
  async updateComment(data: {
    commentId: number;
    postId: number;
    userId: number;
    content?: string;
    newImage?: CommentImageInput;
    removeImage?: boolean;
  }) {
    return await prisma.$transaction(async (tx) => {
      const current = await tx.comment.findFirst({
        where: {
          id: data.commentId,
          postId: data.postId,
          userId: data.userId,
        },
        include: {
          image: { select: commentImageSelect },
        },
      });

      if (!current) {
        return null;
      }

      const nextContent =
        data.content !== undefined ? data.content : current.content;
      const willHaveImage =
        Boolean(data.newImage) ||
        (current.imageId !== null && !data.removeImage);

      if (!nextContent && !willHaveImage) {
        throw new AppError("Comment must have content or an image", 400);
      }

      let nextImageId: number | null | undefined = undefined;
      let oldImageId: number | null = null;
      let deletedImagePath: string | null = null;

      if (data.newImage) {
        const createdImage = await tx.image.create({
          data: {
            publicId: data.newImage.publicId,
            fileName: data.newImage.fileName,
            filePath: data.newImage.filePath,
          },
        });
        nextImageId = createdImage.id;
        if (current.image) {
          oldImageId = current.image.id;
          deletedImagePath = current.image.filePath;
        }
      } else if (data.removeImage) {
        nextImageId = null;
        if (current.image) {
          oldImageId = current.image.id;
          deletedImagePath = current.image.filePath;
        }
      }

      const updatedComment = await tx.comment.update({
        where: { id: data.commentId },
        data: {
          ...(data.content !== undefined ? { content: data.content } : {}),
          ...(nextImageId !== undefined ? { imageId: nextImageId } : {}),
        },
        include: commentInclude,
      });

      if (oldImageId !== null) {
        await tx.image.deleteMany({
          where: { id: oldImageId },
        });
      }

      return {
        comment: updatedComment,
        deletedImagePath,
      };
    });
  }

  /**
   * Atomically deletes a comment, decrements Post.commentCount safely,
   * and deletes its associated Image row if present.
   */
  async deleteCommentAndDecrementCount(data: {
    commentId: number;
    postId: number;
  }) {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.comment.findFirst({
        where: {
          id: data.commentId,
          postId: data.postId,
        },
        include: {
          image: { select: commentImageSelect },
        },
      });

      if (!existing) {
        return null;
      }

      const deleted = await tx.comment.deleteMany({
        where: {
          id: data.commentId,
          postId: data.postId,
        },
      });

      if (deleted.count === 0) {
        return null;
      }

      await tx.post.updateMany({
        where: {
          id: data.postId,
          commentCount: { gt: 0 },
        },
        data: {
          commentCount: { decrement: 1 },
        },
      });

      if (existing.image) {
        await tx.image.deleteMany({
          where: { id: existing.image.id },
        });
      }

      return {
        deletedCommentId: data.commentId,
        deletedImagePath: existing.image?.filePath ?? null,
      };
    });
  }
}

export default CommentRepository;
