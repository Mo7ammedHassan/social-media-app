import { Router } from "express";
import createPostController from "./create-post/controller";
import { authenticate } from "../../middlewares/authentication";
import upload from "../../middlewares/storage-multer";
import feedController from "./feed/controller";
import createPostWithoutImageController from "./create post without image/controller";
import getPostByIdController from "./get-post-by-Id/controller";
import softDeletePostController from "./soft-delete/controller";
import updatePostController from "./update-post/controller";
import createShareController from "./share-post/controller";
import validate from "../../middlewares/validate-body.middleware";
import { createShareSchema } from "./share-post/validation";
import getUserTimelineController from "./user-timeline/controller";
import savePostController from "./saved-posts/save-post/controller";
import unsavePostController from "./saved-posts/unsave-post/controller";
import listSavedPostsController from "./saved-posts/list-saved-posts/controller";
import createCommentController from "./comments/create-comment/controller";
import listCommentsController from "./comments/list-comments/controller";
import updateCommentController from "./comments/update-comment/controller";
import deleteCommentController from "./comments/delete-comment/controller";
import createReplyController from "./comments/create-reply/controller";
import listRepliesController from "./comments/list-replies/controller";
import toggleReactController from "./reacts/toggle-react/controller";
import { toggleReactSchema } from "./reacts/toggle-react/validation";
import listReactsController from "./reacts/list-reacts/controller";
import removeReactController from "./reacts/remove-react/controller";
import toggleCommentReactController from "./comments/reacts/toggle-react/controller";
import listCommentReactsController from "./comments/reacts/list-reacts/controller";
import removeCommentReactController from "./comments/reacts/remove-react/controller";

const postRouter = Router();

postRouter.use(authenticate);

// Feed & Timeline
postRouter.get("/feed", feedController); // Home feed
postRouter.get("/user/:username", getUserTimelineController); // User timeline

// Saved Posts (must stay before /:postId)
postRouter.get("/saved", listSavedPostsController); // List saved posts
postRouter.post("/:postId/save", savePostController); // Save post
postRouter.delete("/:postId/save", unsavePostController); // Unsave post

// Create & Share
postRouter.post("/create-without-image", createPostWithoutImageController); // Create text post
postRouter.post("/create", upload.array("images", 30), createPostController); // Create post with images
postRouter.post("/:sourcePostId/share", validate(createShareSchema), createShareController); // Share post

// Comments
postRouter.post("/:postId/comments", upload.single("image"), createCommentController); // Add comment
postRouter.get("/:postId/comments", listCommentsController); // List post comments
postRouter.patch("/:postId/comments/:commentId", upload.single("image"), updateCommentController); // Update comment
postRouter.delete("/:postId/comments/:commentId", deleteCommentController); // Delete comment

// Comment Replies
postRouter.post("/:postId/comments/:commentId/replies", upload.single("image"), createReplyController); // Add comment reply
postRouter.get("/:postId/comments/:commentId/replies", listRepliesController); // List comment replies

// Reactions
postRouter.post("/:postId/reacts", validate(toggleReactSchema), toggleReactController); // Toggle post reaction
postRouter.get("/:postId/reacts", listReactsController); // List post reactions
postRouter.delete("/:postId/reacts", removeReactController); // Remove post reaction

// Comment Reactions
postRouter.post("/:postId/comments/:commentId/reacts", validate(toggleReactSchema), toggleCommentReactController); // Toggle comment reaction
postRouter.get("/:postId/comments/:commentId/reacts", listCommentReactsController); // List comment reactions
postRouter.delete("/:postId/comments/:commentId/reacts", removeCommentReactController); // Remove comment reaction

// Single Post (keep /:postId last)
postRouter.get("/:postId", getPostByIdController); // Get post details
postRouter.patch("/:postId", upload.array("images", 30), updatePostController); // Update post
postRouter.delete("/:postId", softDeletePostController); // Soft delete post

export default postRouter;
