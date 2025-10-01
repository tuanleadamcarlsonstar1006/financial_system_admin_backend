import { Request, Response } from "express";
import { prisma } from "../configs/prisma";
import { Prisma } from "@prisma/client";
import { ChainId } from "../types";
export const abstractXp_link = async (req: Request, res: Response) => {
  try {
    const agwUserWallets = await prisma.$queryRaw<
      { raw_address: string; agw_address: string }[]
    >`
      SELECT
        w.address AS raw_address,
        a.agw_address
      FROM "AGWLink" a
      INNER JOIN "Wallet" w
        ON a.user_id = w.user_id
      WHERE w.chain_id = ${ChainId.Abstract}
    `;

    if (!agwUserWallets.length) {
      return res.status(200).send("No data available");
    }

    res.setHeader("Content-Type", "text/plain");

    let responseText = "raw_address,agw_address\r\n";
    agwUserWallets.forEach((entry) => {
      responseText += `${entry.raw_address},${entry.agw_address}\r\n`;
    });

    res.status(200).send(responseText);
  } catch (error) {
    res
      .status(500)
      .send(
        `failed to fetch wallets, error: ${
          error instanceof Error ? error.message : "error"
        }`
      );
  }
};
