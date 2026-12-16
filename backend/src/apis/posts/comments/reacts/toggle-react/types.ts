import ReactType from "../../../../../enums/react-type";

export interface ToggleCommentReactInput {
  currentUserId: number;
  postId: number;
  commentId: number;
  reactType: ReactType;
}
