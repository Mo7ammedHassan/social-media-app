import { CreateCommentImageDTO } from "../create-comment/types";

export interface UpdateCommentInput {
  currentUserId: number;
  postId: number;
  commentId: number;
  content?: string;
  newImage?: CreateCommentImageDTO;
  removeImage?: boolean;
}
