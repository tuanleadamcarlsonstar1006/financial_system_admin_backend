import express from "express";
import {
  getVolumeData,
  getTransactionData,
  getUserData,
} from "../services/volumeController";
import { isAuth } from "../middlewares/isAuth.middleware";

export const volumeRouter = express.Router();

volumeRouter.get("/volume-data", isAuth, getVolumeData);
volumeRouter.get("/transaction-data", isAuth, getTransactionData);
volumeRouter.get("/user-data", isAuth, getUserData);
