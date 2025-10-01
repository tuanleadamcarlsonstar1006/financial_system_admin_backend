import express from "express";

import * as tradeController from "../services/tradeController";

export const tradeRouter = express.Router();

tradeRouter.get("/", tradeController.getAllTrades);