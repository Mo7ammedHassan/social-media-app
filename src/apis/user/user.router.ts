import { Router } from "express";
import { authenticate } from "../../middlewares/authentication";
import upload from "../../middlewares/storage-multer";
import validate from "../../middlewares/validate-body.middleware";
import deleteAccountController from "./account/delete-account/controller";
import { deleteAccountSchema } from "./account/delete-account/validation";
import updateAccountController from "./account/update-account/controller";
import { updateAccountSchema } from "./account/update-account/validation";
import removeAvatarController from "./avatar/remove-avatar/controller";
import updateAvatarController from "./avatar/update-avatar/controller";
import removeCoverController from "./cover/remove-cover/controller";
import updateCoverController from "./cover/update-cover/controller";
import getMyProfileController from "./profile/get-my-profile/controller";
import getProfileByUsernameController from "./profile/get-profile-by-username/controller";
import updateProfileController from "./profile/update-data/controller";
import { updateProfileSchema } from "./profile/update-data/validation";
import searchUsersController from "./search-users/controller";

const userRouter = Router();

userRouter.use(authenticate);

// ------- Search & Account -------
userRouter.get("/search", searchUsersController);
userRouter.patch(
  "/me",
  validate(updateAccountSchema),
  updateAccountController,
);
userRouter.delete(
  "/me",
  validate(deleteAccountSchema),
  deleteAccountController,
);

// ------- Profile & Avatar (keep /profile/me* before /profile/:username) -------
userRouter.get("/profile/me", getMyProfileController);
userRouter.patch(
  "/profile/me/update-data",
  validate(updateProfileSchema),
  updateProfileController,
);
userRouter.patch(
  "/profile/me/avatar",
  upload.single("avatar"),
  updateAvatarController,
);
userRouter.delete("/profile/me/avatar", removeAvatarController);
userRouter.patch(
  "/profile/me/cover",
  upload.single("cover"),
  updateCoverController,
);
userRouter.delete("/profile/me/cover", removeCoverController);

userRouter.get("/profile/:username", getProfileByUsernameController);

export default userRouter;
