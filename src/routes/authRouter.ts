import express from "express";

import * as authController from "../services/authController";
import { isAuth, AuthInfo } from "../middlewares/isAuth.middleware";
export const authRouter = express.Router();

authRouter.post("/", authController.getToken);
authRouter.post("/refresh-token", authController.getRefreshToken);
authRouter.get("/me", isAuth, AuthInfo, authController.me);
