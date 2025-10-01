import express from "express";
import { groupchart } from "../services/groupChartController";
export const groupChartRouter = express.Router();
import { isAuth } from "../middlewares/isAuth.middleware";

groupChartRouter.get("/group-chart", isAuth, groupchart);
