import { Router } from "express";
import { authenticate } from "../../middlewares/authentication";
import upload from "../../middlewares/storage-multer";
import validate from "../../middlewares/validate-body.middleware";
import cancelGroupRequestController from "./group-management/cancel-group-request/controller";
import checkUserJoinedToGroupController from "./group-management/check-user-joined-to-group/controller";
import createGroupController from "./group-management/create-group/controller";
import discoverMembersController from "./group-management/discover-members/controller";
import groupDetailsController from "./group-management/group-details/controller";
import leaveGroupController from "./group-management/leave-group/controller";
import listRequestsJoinToGroupController from "./group-management/list-requests-join-to-group/controller";
import myGroupsController from "./group-management/my-groups/controller";
import removeMemberController from "./group-management/remove-member/controller";
import requestJoinToGroupController from "./group-management/request-join-to group/controller";
import searchGroupsController from "./group-management/search-groups/controller";
import transferOwnershipController from "./group-management/transfer-ownership/controller";
import updateGroupRequestStatusController from "./group-management/update-group-request-status/controller";
import updateGroupController from "./group-management/update-group/controller";
import updateRoleController from "./group-management/update-role/controller";
import createPostController from "./posts/create-post/controller";
import listPostsController from "./posts/list-posts/controller";
import updateGroupPostStatusController from "./posts/update-post-status/controller";
import { updateGroupPostStatusSchema } from "./posts/update-post-status/validation";

const groupRouter = Router();

groupRouter.use(authenticate);

// Static routes before /:groupId
groupRouter.get("/my-groups", myGroupsController);
groupRouter.get("/search", searchGroupsController);
groupRouter.post("/create", upload.single("cover"), createGroupController);

groupRouter.patch("/:groupId", upload.single("cover"), updateGroupController);
groupRouter.get("/:groupId/group-details", groupDetailsController);
groupRouter.get("/:groupId/discover-members", discoverMembersController);
groupRouter.patch("/:groupId/update-role/:targetUserid", updateRoleController);
groupRouter.patch(
  "/:groupId/transfer-ownership/:targetUserId",
  transferOwnershipController,
);
groupRouter.delete(
  "/:groupId/members/:targetUserId",
  removeMemberController,
);
groupRouter.delete("/:groupId/leave", leaveGroupController);

groupRouter.post(
  "/:groupId/posts/create",
  upload.array("images", 30),
  createPostController,
);
groupRouter.get("/:groupId/posts/list", listPostsController);
groupRouter.patch(
  "/:groupId/posts/:postId/status",
  validate(updateGroupPostStatusSchema),
  updateGroupPostStatusController,
);

groupRouter.post("/:groupId/request-join", requestJoinToGroupController);
groupRouter.get(
  "/:groupId/check-user-joined-to-group",
  checkUserJoinedToGroupController,
);
groupRouter.delete("/:groupId/cancel-request", cancelGroupRequestController);
groupRouter.get(
  "/:groupId/list-requests-join",
  listRequestsJoinToGroupController,
);
groupRouter.patch(
  "/:groupId/requests-join/:requestId",
  updateGroupRequestStatusController,
);

export default groupRouter;
