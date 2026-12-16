import GroupRepository from "../../../../Repositories/group.repository";

const groupRepo = new GroupRepository();

const searchGroupsService = async (
  userId: number,
  query: string,
  limit: number,
  cursor?: number,
) => {
  const rows = await groupRepo.searchGroups(query, limit, cursor);
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && pageRows.length > 0 ? pageRows[pageRows.length - 1].id : null;

  const { memberships, requests } = await groupRepo.getUserGroupStatuses(
    userId,
    pageRows.map((group) => group.id),
  );

  const groups = pageRows.map((group) => ({
    ...group,
    membershipRole: memberships.get(group.id) ?? null,
    joinRequestStatus: requests.get(group.id) ?? null,
  }));

  return { groups, nextCursor, hasMore };
};

export default searchGroupsService;
