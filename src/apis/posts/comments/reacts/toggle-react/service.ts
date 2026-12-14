import CommentRepository from "../../../../../Repositories/comment.repository";
import PostRepository, { PostStatus } from "../../../../../Repositories/post.repository";
import ReactRepository from "../../../../../Repositories/react.repository";
import AppError from "../../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../../can-view-post";
import { notifySafely } from "../../../../notifications/notify";
import {
  NotificationActionType,
  NotificationEntityType,
} from "../../../../../enums/notification.enum";
import { ToggleCommentReactInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();
const reactRepo = new ReactRepository();

/**
 * Toggles a user's reaction on a comment or reply inside an approved, visible post
 * and keeps Comment reaction counters synchronized atomically.
 */
const toggleCommentReactService = async ({
  currentUserId,
  postId,
  commentId,
  reactType,
}: ToggleCommentReactInput) => {
  const [post, comment] = await Promise.all([
    postRepo.findPostAccessData(postId),
    commentRepo.findByIdWithImage(commentId),
  ]);

  if (!post || post.deletedAt) {
    throw new AppError("Post not found or deleted", 404);
  }

  if (post.status !== PostStatus.approved) {
    throw new AppError("Only approved posts can be reacted to", 403);
  }

  const preloadedPosts = new Map<number, PostAccessData>([[post.id, post]]);
  const allowed = await canViewPost(
    currentUserId,
    post.id,
    new Set(),
    preloadedPosts,
  );

  if (!allowed) {
    throw new AppError("You are not allowed to react to this comment", 403);
  }

  if (!comment || comment.postId !== postId) {
    throw new AppError("Comment not found", 404);
  }

  const result = await reactRepo.toggleCommentReact({
    postId,
    commentId,
    userId: currentUserId,
    reactType,
  });

  if (result.action === "added" || result.action === "updated") {
    await notifySafely({
      recipientId: comment.userId,
      actorId: currentUserId,
      actionType: NotificationActionType.COMMENT_REACT,
      entityType: NotificationEntityType.COMMENT,
      entityId: commentId,
      content: `reacted with ${reactType} on your comment`,
    });
  }

  return result;
};

export default toggleCommentReactService;
