import { Request, Response } from "express";
import type { NextFunction } from "express";
import { OAuth2Client } from "google-auth-library";
import { clientId } from "../configs/constants";
import { DELETE_USER_PERMISSION_LIST } from "../configs/constants";

const client = new OAuth2Client();

/**
The purpose of this function is 
1. Verify if the token is proper gauth token
2. Verify if domain is looter.ai 
*/
async function verify(token: string) {
  try {
    if (!token) {
      return false;
    }
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: clientId,
    });

    const payload = ticket.getPayload();
    if (!payload) {
      return false;
    }
    const domain = payload["hd"];
    return domain === "looter.ai";
  } catch (error) {
    console.error(error);
    return false;
  }
}

export async function getEmailFromToken(token: string) {
  try {
    if (!token) {
      return "";
    }
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: clientId,
    });

    const payload = ticket.getPayload();
    if (!payload) {
      return "";
    }
    const email = payload["email"] as string | undefined;
    return email ?? "";
  } catch (error) {
    console.error(error);
    return "";
  }
}

declare global {
  namespace Express {
    interface Request {
      auth?: { email: string; canDelete: boolean };
    }
  }
}

export const AuthInfo = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const auth = req.headers.authorization;
  const token = (auth ?? "").split(" ")[1];
  const email = await getEmailFromToken(token ?? "");
  req.auth = { email, canDelete: DELETE_USER_PERMISSION_LIST.includes(email) };
  next();
};

export const mustBeDeleteAllowed = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (req.auth?.canDelete) return next();
  return res.status(403).send("Not allowed to delete users");
};

export const isAuth = async (req: Request, res: Response, next: () => void) => {
  const auth = req.headers.authorization;
  const token = (auth ?? "").split(" ")[1];
  const isValid = await verify(token ?? "");
  if (isValid) {
    next();
  } else {
    res.status(401).send("Access forbidden");
  }
};
