import ReactType from "../../../../../enums/react-type";

export interface ListCommentReactsInput {
  currentUserId: number;
  postId: number;
  commentId: number;
  reactType?: ReactType;
  limit: number;
  cursor?: number;
}
