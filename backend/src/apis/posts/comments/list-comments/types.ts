export interface ListCommentsInput {
  currentUserId: number;
  postId: number;
  limit: number;
  cursor?: number;
}
