import GroupRole from "../../../../enums/group-role";
import GroupRepository from "../../../../Repositories/group.repository";
import AppError from "../../../../utils/app-error";
import { createPublicId } from "../../../../utils/create-public-id";
import {
  cleanupUploadedFile,
  validateUploadedImageFile,
} from "../../../../utils/image-upload";

const groupRepo = new GroupRepository();

export interface UpdateGroupInput {
  groupId: number;
  actorId: number;
  name?: string;
  description?: string | null;
  rules?: string | null;
  isOpen?: boolean;
  isPrivate?: boolean;
  canAnyOneWritePost?: boolean;
  removeCover?: boolean;
  file?: {
    path: string;
    filename: string;
    mimetype: string;
    size: number;
  };
}

const updateGroupService = async (input: UpdateGroupInput) => {
  const [group, member] = await Promise.all([
    groupRepo.getGroup(input.groupId),
    groupRepo.getMember(input.groupId, input.actorId),
  ]);

  if (!group) {
    await cleanupUploadedFile(input.file?.path);
    throw new AppError("Group not found", 404);
  }

  if (
    !member ||
    (member.role !== GroupRole.owner && member.role !== GroupRole.admin)
  ) {
    await cleanupUploadedFile(input.file?.path);
    throw new AppError(
      "Only group owners and admins can update group settings",
      403,
    );
  }

  if (input.file) {
    await validateUploadedImageFile(input.file, "Group cover");
  }

  let result;
  try {
    result = await groupRepo.updateGroup({
      groupId: input.groupId,
      name: input.name,
      description: input.description,
      rules: input.rules,
      isOpen: input.isOpen,
      isPrivate: input.isPrivate,
      canAnyOneWritePost: input.canAnyOneWritePost,
      removeCover: input.removeCover,
      newCover: input.file
        ? {
            publicId: createPublicId(),
            fileName: input.file.filename,
            filePath: input.file.path,
          }
        : undefined,
    });
  } catch (error) {
    await cleanupUploadedFile(input.file?.path);
    throw error;
  }

  if (!result) {
    await cleanupUploadedFile(input.file?.path);
    throw new AppError("Group not found", 404);
  }

  await cleanupUploadedFile(result.deletedImagePath);

  return result.group;
};

export default updateGroupService;
