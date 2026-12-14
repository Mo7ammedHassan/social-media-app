import CommentRepository from "../../../../../Repositories/comment.repository";
import PostRepository, { PostStatus } from "../../../../../Repositories/post.repository";
import ReactRepository from "../../../../../Repositories/react.repository";
import AppError from "../../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../../can-view-post";
import { RemoveCommentReactInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();
const reactRepo = new ReactRepository();

/**
 * Idempotently removes the caller's reaction from a comment or reply
 * inside an approved, visible post.
 */
const removeCommentReactService = async ({
  currentUserId,
  postId,
  commentId,
}: RemoveCommentReactInput) => {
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
    throw new AppError(
      "You are not allowed to remove reaction on this comment",
      403,
    );
  }

  if (!comment || comment.postId !== postId) {
    throw new AppError("Comment not found", 404);
  }

  return await reactRepo.removeCommentReact({
    postId,
    commentId,
    userId: currentUserId,
  });
};

export default removeCommentReactService;
