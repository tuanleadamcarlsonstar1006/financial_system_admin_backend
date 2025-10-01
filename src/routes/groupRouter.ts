import express from "express";
import * as groupController from '../services/groupController'
export const groupRouter = express.Router();

groupRouter.put("/add", groupController.addGroup);
groupRouter.get("/", groupController.getAllGroups);
groupRouter.get("/:id", groupController.getGroup);
groupRouter.delete("/:id", groupController.deleteGroup);
groupRouter.put("/:id", groupController.updateGroup);
// groupRouter.post("/deleteGroupUser", groupController.deleteGroupUser)
groupRouter.post("/addGroupUser", groupController.addGroupUser)