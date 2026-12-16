import GroupRole from "../../../../enums/group-role";
import GroupRepository from "../../../../Repositories/group.repository";
import AppError from "../../../../utils/app-error";

const groupRepo = new GroupRepository();

const removeMemberService = async (
  groupId: number,
  actorId: number,
  targetUserId: number,
) => {
  const [group, actorMember, targetMember] = await Promise.all([
    groupRepo.getGroup(groupId),
    groupRepo.getMember(groupId, actorId),
    groupRepo.getMember(groupId, targetUserId),
  ]);

  if (!group) {
    throw new AppError("Group not found", 404);
  }

  if (
    !actorMember ||
    (actorMember.role !== GroupRole.owner &&
      actorMember.role !== GroupRole.admin)
  ) {
    throw new AppError(
      "Only group owners and admins can remove members",
      403,
    );
  }

  if (targetUserId === actorId) {
    throw new AppError("Use leave group to exit the group", 400);
  }

  if (!targetMember) {
    throw new AppError("Member not found in this group", 404);
  }

  if (targetMember.role === GroupRole.owner) {
    throw new AppError("You cannot remove the group owner", 403);
  }

  if (
    actorMember.role === GroupRole.admin &&
    targetMember.role === GroupRole.admin
  ) {
    throw new AppError("Only the group owner can remove an admin", 403);
  }

  const removed = await groupRepo.kickMember(groupId, targetUserId);
  if (removed.count === 0) {
    throw new AppError("Member not found in this group", 404);
  }
};

export default removeMemberService;
