import ReactType from "../../../../enums/react-type";

export interface ListReactsInput {
  currentUserId: number;
  postId: number;
  reactType?: ReactType;
  limit: number;
  cursor?: number;
}
