import type { Request, Response } from "express";
import { OAuth2Client, UserRefreshClient } from "google-auth-library";
import { clientId, clientSecret } from "../configs/constants";

const oAuth2Client = new OAuth2Client(clientId, clientSecret, "postmessage");

export const getToken = async (req: Request, res: Response) => {
  const { tokens } = await oAuth2Client.getToken(req.body.code); // exchange code for tokens
  res.json(tokens);
};

export const getRefreshToken = async (req: Request, res: Response) => {
  const user = new UserRefreshClient(
    clientId,
    clientSecret,
    req.body.refreshToken
  );

  try {
    const { credentials } = await user.refreshAccessToken(); // obtain new tokens
    res.json(credentials);
  } catch (error) {
    console.log(error);
  }
};

export const me = (req: Request, res: Response) => {
  res.json({ email: req.auth?.email ?? "", canDelete: !!req.auth?.canDelete });
};
