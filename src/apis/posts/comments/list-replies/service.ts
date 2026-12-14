import CommentRepository from "../../../../Repositories/comment.repository";
import PostRepository from "../../../../Repositories/post.repository";
import AppError from "../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../can-view-post";
import { ListRepliesInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();

/**
 * Lists direct replies to a comment on a visible post ordered oldest-to-newest.
 */
const listRepliesService = async ({
  currentUserId,
  postId,
  parentCommentId,
  limit,
  cursor,
}: ListRepliesInput) => {
  const [post, parentComment] = await Promise.all([
    postRepo.findPostAccessData(postId),
    commentRepo.findByIdWithImage(parentCommentId),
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
    throw new AppError("You are not allowed to view replies on this post", 403);
  }

  if (!parentComment || parentComment.postId !== postId) {
    throw new AppError("Parent comment not found", 404);
  }

  const result = await commentRepo.listReplies({
    postId,
    parentCommentId,
    limit,
    cursor,
  });

  if (!result) {
    throw new AppError("Invalid cursor", 400);
  }

  return result;
};

export default listRepliesService;
