import FriendRepository from "../../../Repositories/friends.repository";
import UserRepository from "../../../Repositories/user.repository";

const userRepo = new UserRepository();
const friendRepo = new FriendRepository();

export interface SearchUsersParams {
  currentUserId: number;
  query: string;
  limit: number;
  cursor?: number;
}

const searchUsersService = async ({
  currentUserId,
  query,
  limit,
  cursor,
}: SearchUsersParams) => {
  const rows = await userRepo.searchUsers({
    currentUserId,
    query,
    limit,
    cursor,
  });

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && pageRows.length > 0 ? pageRows[pageRows.length - 1].id : null;

  const statusMap = await friendRepo.getFriendshipStatusesForUsers(
    currentUserId,
    pageRows.map((user) => user.id),
  );

  const users = pageRows.map((user) => ({
    id: user.id,
    publicId: user.publicId,
    username: user.username,
    name: user.name,
    image: user.image,
    isPrivate: user.profile?.isPrivate ?? false,
    friendshipStatus: statusMap.get(user.id) ?? null,
  }));

  return { users, nextCursor, hasMore };
};

export default searchUsersService;
