export interface ListNotificationsInput {
  currentUserId: number;
  isRead?: boolean;
  limit: number;
  cursor?: number;
}
