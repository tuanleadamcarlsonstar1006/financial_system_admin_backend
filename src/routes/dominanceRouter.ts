import express from "express";
import { getdominanceData } from "../services/dominanceController";
import { isAuth } from "../middlewares/isAuth.middleware";

export const dominanceRouter = express.Router();

dominanceRouter.get("/dominance-data", isAuth, getdominanceData);
