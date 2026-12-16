import { Request, Response } from "express";
import { catchError } from "../../../../utils/catch-error";
import updateAccountService from "./service";

const updateAccountController = catchError(
  async (req: Request<{}, {}, { name: string }>, res: Response) => {
    const user = await updateAccountService(+req.user.id, req.body.name);

    return res.status(200).json({
      success: true,
      message: "Account updated successfully",
      data: { user },
    });
  },
);

export default updateAccountController;
