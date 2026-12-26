import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import getMyProfileService from "./service";

const getMyProfileController = catchError(async (req :Request, res:Response) => {
   
  const userId = +req.user.id;
  const profile = await getMyProfileService(userId);
  return res.status(200).json({ success: true,data:profile });
});

export default getMyProfileController;