import { Request, Response } from "express";
import { prisma } from "../configs/prisma";
import { getPrice } from "../utils/birdeyeUtils";
import { getNativeDecimals } from "../utils/chainUtils";
import { TimeRange } from "../types";
import { BIRDEYE_ITEM } from "../utils/birdeyeUtils";

interface GroupChartDataItem {
  date: string;
  groups: Record<string, string>;
}

const SUPPORTED_RANGES: Record<TimeRange, number> = {
  week: 7,
  month: 30,
  "3month": 90,
  "24h": 1,
  "72h": 3,
};

const generateAllDatesInRange = (start: Date, end: Date): string[] => {
  const dates: string[] = [];
  const current = new Date(start);
  while (current <= end) {
    dates.push(current.toISOString().split("T")[0]);
    current.setDate(current.getDate() + 1);
  }
  return dates;
};

export const groupchart = async (req: Request, res: Response) => {
  try {
    const { timeRange = "month" } = req.query as { timeRange?: TimeRange };

    if (!["week", "month", "3month"].includes(timeRange)) {
      return res.status(400).json({
        status: false,
        message: "Invalid timeRange. Must be one of: week, month, 3month",
      });
    }

    const days = SUPPORTED_RANGES[timeRange];
    const now = new Date();
    const startDate = new Date(now.getTime() - days * 86400000);
    const endDate = new Date(now.getTime());

    const allDates = generateAllDatesInRange(startDate, endDate);

    const groups = await prisma.group.findMany({
      select: { id: true, group_name: true },
    });

    if (!groups.length) {
      return res
        .status(404)
        .json({ status: false, message: "No groups found" });
    }

    const groupMap = new Map<number, string>();
    groups.forEach((g) => groupMap.set(g.id, g.group_name));

    const groupStatuses = await prisma.groupStatus.findMany({
      select: { group_id: true, user_id: true },
    });

    const userGroupMap = new Map<number, number>();
    groupStatuses.forEach(({ group_id, user_id }) => {
      userGroupMap.set(Number(user_id), Number(group_id));
    });

    const startTimestamp = Math.floor(startDate.getTime() / 1000);
    const endTimestamp = Math.floor(endDate.getTime() / 1000);

    const trades = await prisma.trade.findMany({
      where: {
        created_at: {
          gte: new Date(startTimestamp * 1000),
          lt: new Date(endTimestamp * 1000),
        },
      },
      select: {
        user_id: true,
        chain_id: true,
        created_at: true,
        native_amount: true,
      },
    });

    const dateGroupMap = new Map<string, Map<number, number>>();

    trades.forEach((trade) => {
      const group_id = userGroupMap.get(Number(trade.user_id));
      if (!group_id) return;

      const date = trade.created_at.toISOString().split("T")[0];
      if (!dateGroupMap.has(date)) {
        dateGroupMap.set(date, new Map<number, number>());
      }

      const groupAmounts = dateGroupMap.get(date)!;
      const currentAmount = groupAmounts.get(group_id) || 0;
      groupAmounts.set(
        group_id,
        currentAmount + Math.abs(Number(trade.native_amount))
      );
    });

    const uniqueChainIds = [...new Set(trades.map((t) => t.chain_id))];
    const priceMap: Record<number, Record<string, number>> = {};

    for (const chainId of uniqueChainIds) {
      const prices: BIRDEYE_ITEM[] | null = await getPrice(
        chainId,
        startTimestamp,
        endTimestamp,
        timeRange
      );

      if (!prices) continue;

      priceMap[chainId] = {};
      prices.forEach((item) => {
        const date = new Date(item.unixTime * 1000).toISOString().split("T")[0];
        priceMap[chainId][date] = item.value;
      });
    }

    const results: GroupChartDataItem[] = allDates.map((date) => {
      const groupsData: Record<string, string> = {};

      groups.forEach((group) => {
        groupsData[group.group_name] = "0.000000";
      });

      const groupAmounts = dateGroupMap.get(date);
      if (groupAmounts) {
        groupAmounts.forEach((amount, groupId) => {
          const groupName = groupMap.get(groupId);
          if (!groupName) return;

          const dateTrades = trades.filter((t) => {
            const tradeDate = t.created_at.toISOString().split("T")[0];
            return (
              tradeDate === date &&
              userGroupMap.get(Number(t.user_id)) === groupId
            );
          });

          let totalUSD = 0;
          dateTrades.forEach((trade) => {
            try {
              const decimals = getNativeDecimals(trade.chain_id);
              const adjustedNative =
                Math.abs(Number(trade.native_amount)) / Math.pow(10, decimals);
              const price = priceMap[trade.chain_id]?.[date] || 0;
              totalUSD += adjustedNative * price;
            } catch {}
          });

          groupsData[groupName] = totalUSD.toFixed(6);
        });
      }

      return { date, groups: groupsData };
    });

    return res.status(200).json({ status: true, data: results });
  } catch (error) {
    console.error("Group chart error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch group chart data",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
