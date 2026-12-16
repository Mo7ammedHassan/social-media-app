import GroupRepository from "../../../../Repositories/group.repository";
import AppError from "../../../../utils/app-error";

const groupRepo = new GroupRepository();

const cancelGroupRequestService = async (groupId: number, userId: number) => {
  const group = await groupRepo.getGroup(groupId);
  if (!group) {
    throw new AppError("Group not found", 404);
  }

  const deleted = await groupRepo.cancelPendingJoinRequest(groupId, userId);
  if (deleted.count === 0) {
    throw new AppError("No pending join request found for this group", 404);
  }

  return deleted;
};

export default cancelGroupRequestService;
