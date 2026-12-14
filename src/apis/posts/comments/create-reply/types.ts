import { CreateCommentImageDTO } from "../create-comment/types";

export interface CreateReplyInput {
  currentUserId: number;
  postId: number;
  parentCommentId: number;
  content: string;
  image?: CreateCommentImageDTO;
}
