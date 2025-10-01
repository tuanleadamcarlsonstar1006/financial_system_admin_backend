import express from "express";
import { usersChart } from "../services/newUsersController";
import { isAuth } from "../middlewares/isAuth.middleware";

export const usersChartRouter = express.Router();

usersChartRouter.get("/newuser", isAuth, usersChart);
