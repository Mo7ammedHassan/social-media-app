export interface CreateCommentImageDTO {
  publicId: string;
  fileName: string;
  filePath: string;
}

export interface CreateCommentInput {
  currentUserId: number;
  postId: number;
  content: string;
  image?: CreateCommentImageDTO;
}
