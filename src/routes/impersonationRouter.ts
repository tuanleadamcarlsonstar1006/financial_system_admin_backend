import express from "express";
import * as impersonationController from '../services/impersonationController'
export const impersonationRouter = express.Router();

impersonationRouter.put("/add", impersonationController.addImpersonation);
impersonationRouter.get("/", impersonationController.getAllImpersonations);
impersonationRouter.get("/:id", impersonationController.getImpersonation);
impersonationRouter.delete("/:id", impersonationController.deleteImpersonation);