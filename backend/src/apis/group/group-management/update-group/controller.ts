import { Request, Response } from "express";
import { ZodError } from "zod";
import AppError from "../../../../utils/app-error";
import { catchError } from "../../../../utils/catch-error";
import { cleanupUploadedFile } from "../../../../utils/image-upload";
import updateGroupService from "./service";
import { updateGroupSchema } from "./validation";

const updateGroupController = catchError(
  async (req: Request, res: Response) => {
    const groupId = Number(req.params.groupId);
    if (!Number.isInteger(groupId) || groupId <= 0) {
      await cleanupUploadedFile(req.file?.path);
      throw new AppError("A valid group ID is required", 400);
    }

    let parsedBody;
    try {
      parsedBody = updateGroupSchema.parse(req.body ?? {});
    } catch (error) {
      await cleanupUploadedFile(req.file?.path);
      if (error instanceof ZodError) {
        const message = error.issues.map((issue) => issue.message).join(", ");
        throw new AppError(message, 400);
      }
      throw error;
    }

    if (parsedBody.removeCover && req.file) {
      await cleanupUploadedFile(req.file.path);
      throw new AppError(
        "Cannot upload a new cover and remove cover at the same time",
        400,
      );
    }

    const hasBodyField = Object.values(parsedBody).some(
      (value) => value !== undefined,
    );
    if (!hasBodyField && !req.file) {
      throw new AppError("At least one field or cover image must be provided", 400);
    }

    const group = await updateGroupService({
      groupId,
      actorId: +req.user.id,
      ...parsedBody,
      file: req.file,
    });

    return res.status(200).json({
      success: true,
      message: "Group updated successfully",
      data: { group },
    });
  },
);

export default updateGroupController;
