import express from "express";

import * as analyticsController from "../services/analyticsController";

export const analyticsRouter = express.Router();

analyticsRouter.get(
  "/volume/total/eth",
  analyticsController.getOverallETHVolume
);
analyticsRouter.get(
  "/volume/total/sol",
  analyticsController.getOverallSolVolume
);

analyticsRouter.get("/volume/day/eth", analyticsController.getEthVolumePerDay);
analyticsRouter.get("/volume/day/sol", analyticsController.getSolVolumePerDay);
