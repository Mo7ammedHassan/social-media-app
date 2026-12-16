import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import updateProfileService from "./service";
import updateProfileData from "./types";

const updateProfileController = catchError(
  async (
    req: Request<{}, { message: string }, updateProfileData>,
    res: Response,
  ) => {
    const userId = +req.user.id;
    const { ...data } = req.body;
    const updatedProfile = await updateProfileService(userId, data);

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: updatedProfile,
    });
  },
);

export default updateProfileController;
