import { rm } from "node:fs/promises";
import CommentRepository from "../../../../Repositories/comment.repository";
import PostRepository, { PostStatus } from "../../../../Repositories/post.repository";
import AppError from "../../../../utils/app-error";
import canViewPost, { PostAccessData } from "../../can-view-post";
import { UpdateCommentInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();

const cleanupUploadedFile = async (image?: { filePath: string }) => {
  if (!image) return;
  await rm(image.filePath, { force: true });
};

/**
 * Updates a comment owned by the caller, replacing or removing its optional image
 * atomically and cleaning up superseded files on disk after commit.
 */
const updateCommentService = async ({
  currentUserId,
  postId,
  commentId,
  content,
  newImage,
  removeImage,
}: UpdateCommentInput) => {
  const [post, comment] = await Promise.all([
    postRepo.findPostAccessData(postId),
    commentRepo.findByIdWithImage(commentId),
  ]);

  if (!post || post.deletedAt) {
    await cleanupUploadedFile(newImage);
    throw new AppError("Post not found or deleted", 404);
  }

  if (post.status !== PostStatus.approved) {
    await cleanupUploadedFile(newImage);
    throw new AppError("Only comments on approved posts can be updated", 403);
  }

  if (!comment || comment.postId !== postId) {
    await cleanupUploadedFile(newImage);
    throw new AppError("Comment not found", 404);
  }

  if (comment.userId !== currentUserId) {
    await cleanupUploadedFile(newImage);
    throw new AppError("You are not allowed to update this comment", 403);
  }

  const preloadedPosts = new Map<number, PostAccessData>([[post.id, post]]);
  const allowed = await canViewPost(
    currentUserId,
    post.id,
    new Set(),
    preloadedPosts,
  );

  if (!allowed) {
    await cleanupUploadedFile(newImage);
    throw new AppError(
      "You are not allowed to update comments on this post",
      403,
    );
  }

  const nextContent = content !== undefined ? content : comment.content;
  const willHaveImage =
    Boolean(newImage) || (comment.imageId !== null && !removeImage);

  if (!nextContent && !willHaveImage) {
    await cleanupUploadedFile(newImage);
    throw new AppError("Comment must have content or an image", 400);
  }

  let result;
  try {
    result = await commentRepo.updateComment({
      commentId,
      postId,
      userId: currentUserId,
      content,
      newImage,
      removeImage,
    });
  } catch (error) {
    await cleanupUploadedFile(newImage);
    throw error;
  }

  if (!result) {
    await cleanupUploadedFile(newImage);
    throw new AppError("Comment not found", 404);
  }

  if (result.deletedImagePath) {
    await rm(result.deletedImagePath, { force: true });
  }

  return result.comment;
};

export default updateCommentService;
