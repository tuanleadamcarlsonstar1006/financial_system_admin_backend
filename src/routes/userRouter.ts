import express from "express";

import * as userController from "../services/userController";
import {
  isAuth,
  AuthInfo,
  mustBeDeleteAllowed,
} from "../middlewares/isAuth.middleware";

export const userRouter = express.Router();

userRouter.get("/getAllUsers", userController.getAllUsers);
userRouter.get("/getTurnover", userController.getTurnOverUsers);
userRouter.get("/getUsers", userController.getUsersByParams);
userRouter.get("/:id", userController.getUser);
userRouter.put("/:id", userController.updateUser);
userRouter.delete(
  "/delete/:id",
  isAuth,
  AuthInfo,
  mustBeDeleteAllowed,
  userController.deleteUser
);
