import PostRepository, { PostStatus } from "../../../../Repositories/post.repository";
import ReactRepository from "../../../../Repositories/react.repository";
import AppError from "../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../can-view-post";
import { RemoveReactInput } from "./types";

const postRepo = new PostRepository();
const reactRepo = new ReactRepository();

/**
 * Idempotently removes the caller's reaction from an approved, visible post.
 */
const removeReactService = async ({
  currentUserId,
  postId,
}: RemoveReactInput) => {
  const post = await postRepo.findPostAccessData(postId);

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
    throw new AppError("You are not allowed to remove reaction on this post", 403);
  }

  return await reactRepo.removeReact({
    postId,
    userId: currentUserId,
  });
};

export default removeReactService;
