import express from "express";
import * as cmcController from "../services/cmcController";

export const cmcRouter = express.Router();

cmcRouter.get("/total", cmcController.getTotalSupply);
cmcRouter.get("/circulating", cmcController.getCirculatingSupply);
