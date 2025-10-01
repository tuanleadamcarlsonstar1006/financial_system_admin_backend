import express from "express";
import { abstractXP } from "../services/abstactXpController";
import { isAuth } from "../middlewares/isAuth.middleware";

export const abstractXpRouter = express.Router();

abstractXpRouter.get("/abstract_xp_data", isAuth, abstractXP);
