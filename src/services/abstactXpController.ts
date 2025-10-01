import { Request, Response } from "express";
import { prisma } from "../configs/prisma";
import { ChainId } from "../types";
import { Prisma } from "@prisma/client";
import { getPrice } from "../utils/birdeyeUtils";

export const abstractXP = async (req: Request, res: Response) => {
  try {
    const {
      page = "0",
      limit = "10",
      includeCurrent = "false",
      exportCSV = "false",
    } = req.query;

    const isExport = exportCSV === "true";
    const showCurrentWeek = includeCurrent === "true" && !isExport;
    const now = new Date();
    const lastFriday = new Date(now);
    lastFriday.setDate(now.getDate() - ((now.getDay() + 2) % 7));
    lastFriday.setHours(0, 0, 0, 0);

    let time_from: Date;
    let time_to: Date;

    if (isExport || !showCurrentWeek) {
      time_from = new Date(lastFriday);
      time_from.setDate(lastFriday.getDate() - 7);
      time_to = new Date(lastFriday);
      time_to.setDate(lastFriday.getDate() - 1);
      time_to.setHours(23, 59, 59, 999);
    } else {
      time_from = new Date(lastFriday);
      time_to = new Date(now);
    }

    const time_from_ts = Math.floor(time_from.getTime() / 1000);
    const time_to_ts = Math.floor(time_to.getTime() / 1000);
    const agwUsers = await prisma.$queryRaw<
      { user_id: string; agw_address: string }[]
    >`
      SELECT
        a.user_id::text as user_id,
        a.agw_address
      FROM "AGWLink" a
      INNER JOIN "Wallet" w
        ON a.user_id = w.user_id
      WHERE w.chain_id = ${ChainId.Abstract}
    `;

    if (!agwUsers.length) {
      return res.status(200).json({
        status: true,
        data: [],
        totalCount: 0,
        time_from: time_from_ts,
        time_to: time_to_ts,
      });
    }

    const userIds = [...new Set(agwUsers.map((user) => BigInt(user.user_id)))];

    const nowEthpriceData =
      (await getPrice(
        ChainId.Ethereum,
        Math.floor(Date.now() / 1000) - 86400,
        Math.floor(Date.now() / 1000),
        "24h"
      )) || [];

    const nowEthprice = nowEthpriceData[0]?.value || 0;

    const aggregatedTrades = await prisma.$queryRaw<
      {
        user_id: string;
        total_native: string;
        trade_count: bigint;
      }[]
    >`
      SELECT
        user_id::text as user_id,
        SUM(ABS(native_amount::numeric))::text as total_native,
        COUNT(*)::bigint as trade_count
      FROM public."Trade"
      WHERE user_id IN (${Prisma.join(userIds)})
        AND chain_id = ${ChainId.Abstract}
        AND created_at >= to_timestamp(${time_from_ts})
        AND created_at <= to_timestamp(${time_to_ts})
      GROUP BY user_id
      ORDER BY total_native DESC
    `;

    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, username: true, full_name: true },
    });

    const userMap = new Map<
      string,
      { username?: string | null; full_name?: string | null }
    >();
    users.forEach((user) => {
      userMap.set(user.id.toString(), {
        username: user.username,
        full_name: user.full_name,
      });
    });

    const agwAddressMap = new Map<string, string>();
    agwUsers.forEach((item) => {
      agwAddressMap.set(item.user_id, item.agw_address);
    });

    const result = aggregatedTrades.map((trade) => {
      const userInfo = userMap.get(trade.user_id);
      const agw_address = agwAddressMap.get(trade.user_id) || "";

      const ethAmount = parseFloat(trade.total_native) / Math.pow(10, 18);
      const usdAmount = ethAmount * nowEthprice;

      return {
        user_id: trade.user_id,
        name: userInfo?.username || userInfo?.full_name || "",
        eth: ethAmount,
        usd: usdAmount,
        count: Number(trade.trade_count),
        agw_address,
      };
    });

    result.sort((a, b) => b.usd - a.usd);

    const totalCount = result.length;
    const pageNumber = parseInt(page as string);
    const limitNumber = parseInt(limit as string);
    const offset = pageNumber * limitNumber;

    const paginatedResult = isExport
      ? result
      : result.slice(offset, offset + limitNumber);

    res.status(200).json({
      status: true,
      data: paginatedResult,
      totalCount,
      time_from: time_from_ts,
      time_to: time_to_ts,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "failed to fetch volume",
      error: error instanceof Error ? error.message : "error",
    });
  }
};
