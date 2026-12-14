import PostRepository from "../../../../Repositories/post.repository";
import ReactRepository from "../../../../Repositories/react.repository";
import AppError from "../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../can-view-post";
import { ListReactsInput } from "./types";

const postRepo = new PostRepository();
const reactRepo = new ReactRepository();

/**
 * Lists reactions on a visible post with optional reactType filter,
 * cursor pagination, summary counts, and the caller's reaction.
 */
const listReactsService = async ({
  currentUserId,
  postId,
  reactType,
  limit,
  cursor,
}: ListReactsInput) => {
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
    throw new AppError("You are not allowed to view reactions on this post", 403);
  }

  const result = await reactRepo.listByPost({
    postId,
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

export default listReactsService;
