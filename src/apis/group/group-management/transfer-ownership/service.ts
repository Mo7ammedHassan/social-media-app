import {
  NotificationActionType,
  NotificationEntityType,
} from "../../../../enums/notification.enum";
import GroupRole from "../../../../enums/group-role";
import GroupRepository from "../../../../Repositories/group.repository";
import AppError from "../../../../utils/app-error";
import { notifySafely } from "../../../notifications/notify";

const groupRepo = new GroupRepository();

const transferOwnershipService = async (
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

  if (actorMember?.role !== GroupRole.owner) {
    throw new AppError("Only the group owner can transfer ownership", 403);
  }

  if (targetUserId === actorId) {
    throw new AppError("You are already the owner of this group", 400);
  }

  if (!targetMember) {
    throw new AppError("Target user is not an active member of this group", 404);
  }

  const outcome = await groupRepo.transferOwnership(
    groupId,
    actorId,
    targetUserId,
  );

  if (outcome === "owner_changed") {
    throw new AppError("Only the group owner can transfer ownership", 403);
  }

  if (outcome === "target_missing") {
    throw new AppError("Target user is not an active member of this group", 404);
  }

  await notifySafely({
    recipientId: targetUserId,
    actorId,
    actionType: NotificationActionType.GROUP_ROLE_UPDATED,
    entityType: NotificationEntityType.GROUP,
    entityId: groupId,
    content: "transferred group ownership to you",
  });
};

export default transferOwnershipService;
