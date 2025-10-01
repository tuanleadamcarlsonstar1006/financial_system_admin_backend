import express from "express";
import { abstractXp_link } from "../services/abstactXpLinkController";
import { isAuth } from "../middlewares/isAuth.middleware";

export const abstractXpDataLinkRouter = express.Router();

abstractXpDataLinkRouter.get("/abstract_xp_link", abstractXp_link);
