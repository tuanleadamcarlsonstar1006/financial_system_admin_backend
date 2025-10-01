import express from "express";

import * as referralController from "../services/referralController";

export const referralRouter = express.Router();

referralRouter.get("/getReferrers", referralController.getReferrersByParams);
