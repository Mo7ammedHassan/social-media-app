export interface ListRepliesInput {
  currentUserId: number;
  postId: number;
  parentCommentId: number;
  limit: number;
  cursor?: number;
}
