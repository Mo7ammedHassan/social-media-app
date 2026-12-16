import GroupRepository from "../../../../Repositories/group.repository";

const groupRepo = new GroupRepository();

const myGroupsService = async (
  userId: number,
  limit: number,
  cursor?: number,
) => {
  const rows = await groupRepo.getMyGroups(userId, limit, cursor);
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && pageRows.length > 0 ? pageRows[pageRows.length - 1].id : null;

  const groups = pageRows.map((row) => ({
    membershipId: row.id,
    role: row.role,
    joinedAt: row.joinedAt,
    ...row.group,
  }));

  return { groups, nextCursor, hasMore };
};

export default myGroupsService;
