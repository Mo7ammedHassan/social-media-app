import CommentRepository from "../../../../../Repositories/comment.repository";
import PostRepository from "../../../../../Repositories/post.repository";
import ReactRepository from "../../../../../Repositories/react.repository";
import AppError from "../../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../../can-view-post";
import { ListCommentReactsInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();
const reactRepo = new ReactRepository();

/**
 * Lists reactions on a comment or reply inside a visible post with optional
 * reactType filter, cursor pagination, summary counts, and caller reaction.
 */
const listCommentReactsService = async ({
  currentUserId,
  postId,
  commentId,
  reactType,
  limit,
  cursor,
}: ListCommentReactsInput) => {
  const [post, comment] = await Promise.all([
    postRepo.findPostAccessData(postId),
    commentRepo.findByIdWithImage(commentId),
  ]);

  if (!post || post.deletedAt) {
    throw new AppError("Post not found or deleted", 404);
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
      "You are not allowed to view reactions on this comment",
      403,
    );
  }

  if (!comment || comment.postId !== postId) {
    throw new AppError("Comment not found", 404);
  }

  const result = await reactRepo.listByComment({
    commentId,
    currentUserId,
    reactType,
    limit,
    cursor,
  });

  if (!result) {
    throw new AppError("Invalid cursor", 400);
  }

  return result;
};

export default listCommentReactsService;
