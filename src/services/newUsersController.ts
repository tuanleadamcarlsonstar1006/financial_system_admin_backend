import { Request, Response } from "express";
import { prisma } from "../configs/prisma";
import { ChainId, LowercaseChainName } from "../types";
import { ACTIVE_CHAIN_IDS, CHAIN_ID_TO_NAME, CHAIN_NAME_TO_ID } from "../utils/chainUtils";

export const usersChart = async (req: Request, res: Response) => {
  try {
    const { timeRange } = req.query as { timeRange?: string };
    const range = {
      week: 7,
      month: 30,
      "3month": 90,
    };

    const days = range[timeRange as keyof typeof range] || 30;
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - days + 1);

    const newUsers = [];
    for (let i = 0; i < days; i++) {
      const referenceDate = new Date(startDate);
      referenceDate.setDate(startDate.getDate() + i);

      const todayStart = new Date(referenceDate);
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date(referenceDate);
      todayEnd.setHours(23, 59, 59, 999);

      const [today, todayByTxByChain] = await Promise.all([
        prisma.$queryRaw<{ count: bigint }[]>`
          SELECT COUNT(*) as count 
          FROM "User" 
          WHERE created_at >= ${todayStart} 
          AND created_at <= ${todayEnd}
        `.then((result: { count: bigint }[]) => Number(result[0].count)),

        prisma.$queryRaw<{ chain_id: number; count: bigint }[]>`
          SELECT chain_id, COUNT(*) as count 
          FROM (
            SELECT t.user_id, t.chain_id, MIN(t.created_at)
            FROM "Trade" t
            GROUP BY t.user_id, t.chain_id
            HAVING MIN(t.created_at) >= ${todayStart}
              AND MIN(t.created_at) <= ${todayEnd}
          ) as first_trade_users
          GROUP BY chain_id
        `,
      ]);

      const newUsersByTxByChain = {} as Record<LowercaseChainName, number>;
      for (const chainId of ACTIVE_CHAIN_IDS) {
        newUsersByTxByChain[CHAIN_ID_TO_NAME[chainId]] = 0;
      }

      let totalUsersByTx = 0;

      // Process first trade users by chain
      for (const row of todayByTxByChain) {
        if (row.chain_id in ChainId) {
          const chainName = CHAIN_ID_TO_NAME[row.chain_id as ChainId];
          newUsersByTxByChain[chainName] = Number(row.count);
          totalUsersByTx += Number(row.count);
        }
      }

      newUsers.push({
        date: referenceDate.toISOString().split("T")[0],
        timestamp: referenceDate.getTime(),
        time: `${referenceDate.getMonth() + 1}/${referenceDate.getDate()}`,
        current: today,
        currentByTx: totalUsersByTx,
        chainVolumes: newUsersByTxByChain
      });
    }

    return res.status(200).json({
      status: true,
      data: newUsers,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: "failed to get new users",
      error: error instanceof Error ? error.message : "unknown error",
    });
  }
};
