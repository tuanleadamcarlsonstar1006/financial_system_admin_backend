import type { Request, Response } from "express";

export const getTotalSupply = (req: Request, res: Response) => {
  res.send("100000000");
};

export const getCirculatingSupply = (req: Request, res: Response) => {
  res.send("27000000");
};
