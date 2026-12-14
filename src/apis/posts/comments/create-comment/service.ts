import { rm } from "node:fs/promises";
import CommentRepository from "../../../../Repositories/comment.repository";
import PostRepository, { PostStatus } from "../../../../Repositories/post.repository";
import AppError from "../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../can-view-post";
import { notifySafely } from "../../../notifications/notify";
import {
  NotificationActionType,
  NotificationEntityType,
} from "../../../../enums/notification.enum";
import { CreateCommentInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();

const cleanupUploadedFile = async (image?: { filePath: string }) => {
  if (!image) return;
  await rm(image.filePath, { force: true });
};

/**
 * Creates a comment on an approved, visible post and atomically increments Post.commentCount.
 */
const createCommentService = async ({
  currentUserId,
  postId,
  content,
  image,
}: CreateCommentInput) => {
  const post = await postRepo.findPostAccessData(postId);

  if (!post || post.deletedAt) {
    await cleanupUploadedFile(image);
    throw new AppError("Post not found or deleted", 404);
  }

  if (post.status !== PostStatus.approved) {
    await cleanupUploadedFile(image);
    throw new AppError("Only approved posts can be commented on", 403);
  }

  const preloadedPosts = new Map<number, PostAccessData>([[post.id, post]]);
  const allowed = await canViewPost(
    currentUserId,
    post.id,
    new Set(),
    preloadedPosts,
  );

  if (!allowed) {
    await cleanupUploadedFile(image);
    throw new AppError("You are not allowed to comment on this post", 403);
  }

  let createdComment;
  try {
    createdComment = await commentRepo.createCommentAndIncrementCount({
      postId,
      userId: currentUserId,
      content,
      image,
    });
  } catch (error) {
    await cleanupUploadedFile(image);
    throw error;
  }

  if (!createdComment) {
    await cleanupUploadedFile(image);
    throw new AppError("Post not found or not available for commenting", 404);
  }

  await notifySafely({
    recipientId: post.userId,
    actorId: currentUserId,
    actionType: NotificationActionType.POST_COMMENT,
    entityType: NotificationEntityType.POST,
    entityId: postId,
    content: "commented on your post",
  });

  return createdComment;
};

export default createCommentService;
