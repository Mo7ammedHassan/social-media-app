import { rm } from "node:fs/promises";
import CommentRepository from "../../../../Repositories/comment.repository";
import GroupRepository from "../../../../Repositories/group.repository";
import PostRepository, { PostStatus } from "../../../../Repositories/post.repository";
import GroupRole from "../../../../enums/group-role";
import AppError from "../../../../utils/app-error";
import { DeleteCommentInput } from "./types";

const postRepo = new PostRepository();
const commentRepo = new CommentRepository();
const groupRepo = new GroupRepository();

/**
 * Deletes a comment (allowed for comment author, post author, or group owner/admin),
 * atomically decrements Post.commentCount, and cleans up any attached image file.
 */
const deleteCommentService = async ({
  currentUserId,
  postId,
  commentId,
}: DeleteCommentInput) => {
  const [post, comment] = await Promise.all([
    postRepo.findPostAccessData(postId),
    commentRepo.findByIdWithImage(commentId),
  ]);

  if (!post || post.deletedAt) {
    throw new AppError("Post not found or deleted", 404);
  }

  if (post.status !== PostStatus.approved) {
    throw new AppError("Only comments on approved posts can be deleted", 403);
  }

  if (!comment || comment.postId !== postId) {
    throw new AppError("Comment not found", 404);
  }

  let isAllowed =
    comment.userId === currentUserId || post.userId === currentUserId;

  if (!isAllowed && post.group) {
    const membership = await groupRepo.getMember(post.group.id, currentUserId);
    isAllowed =
      membership?.role === GroupRole.owner ||
      membership?.role === GroupRole.admin;
  }

  if (!isAllowed) {
    throw new AppError("You are not allowed to delete this comment", 403);
  }

  const result = await commentRepo.deleteCommentAndDecrementCount({
    commentId,
    postId,
  });

  if (!result) {
    throw new AppError("Comment not found", 404);
  }

  if (result.deletedImagePaths.length > 0) {
    await Promise.all(
      result.deletedImagePaths.map((filePath) => rm(filePath, { force: true })),
    );
  }

  return { commentId, deletedCount: result.deletedCount };
};

export default deleteCommentService;
