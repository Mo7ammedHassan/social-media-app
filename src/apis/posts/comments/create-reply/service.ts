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
import { CreateReplyInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();

const cleanupUploadedFile = async (image?: { filePath: string }) => {
  if (!image) return;
  await rm(image.filePath, { force: true });
};

/**
 * Creates a reply under an existing comment (top-level or nested reply) on an
 * approved, visible post and atomically increments Post.commentCount and parent replyCount.
 */
const createReplyService = async ({
  currentUserId,
  postId,
  parentCommentId,
  content,
  image,
}: CreateReplyInput) => {
  const [post, parentComment] = await Promise.all([
    postRepo.findPostAccessData(postId),
    commentRepo.findByIdWithImage(parentCommentId),
  ]);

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
    throw new AppError("You are not allowed to reply to this comment", 403);
  }

  if (!parentComment || parentComment.postId !== postId) {
    await cleanupUploadedFile(image);
    throw new AppError("Parent comment not found", 404);
  }

  let createdReply;
  try {
    createdReply = await commentRepo.createReplyAndIncrementCounts({
      postId,
      parentCommentId,
      userId: currentUserId,
      content,
      image,
    });
  } catch (error) {
    await cleanupUploadedFile(image);
    throw error;
  }

  await notifySafely({
    recipientId: parentComment.userId,
    actorId: currentUserId,
    actionType: NotificationActionType.COMMENT_REPLY,
    entityType: NotificationEntityType.COMMENT,
    entityId: parentCommentId,
    content: "replied to your comment",
  });

  return createdReply;
};

export default createReplyService;
