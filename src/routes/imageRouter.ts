import express from "express";
import * as imageController from "../services/imageController";

export const imageRouter = express.Router();

imageRouter.get("/", imageController.getPNLCardImage);
