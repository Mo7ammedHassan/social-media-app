import CommentRepository from "../../../../Repositories/comment.repository";
import PostRepository from "../../../../Repositories/post.repository";
import AppError from "../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../can-view-post";
import { ListCommentsInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();

/**
 * Lists comments for a visible post, placing the current user's comments first
 * (oldest-to-newest) followed by other users' comments (oldest-to-newest).
 */
const listCommentsService = async ({
  currentUserId,
  postId,
  limit,
  cursor,
}: ListCommentsInput) => {
  const post = await postRepo.findPostAccessData(postId);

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
    throw new AppError("You are not allowed to view comments on this post", 403);
  }

  const result = await commentRepo.listByPost({
    postId,
    currentUserId,
    limit,
    cursor,
  });

  if (!result) {
    throw new AppError("Invalid cursor", 400);
  }

  return result;
};

export default listCommentsService;
