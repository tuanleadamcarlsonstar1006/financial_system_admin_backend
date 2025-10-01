import { Request, Response } from "express";
import { prisma } from "../configs/prisma";
import { ChainId, LowercaseChainName } from "../types";
import { Prisma } from "@prisma/client";
import axios from "axios";
import {
  getNativeDecimals,
  CHAIN_NAME_TO_ID,
  LAYER2_CHAIN_IDS,
  getChainNameLowercase,
  CHAIN_ID_TO_NAME,
} from "../utils/chainUtils";
import { TimeRange, FilterType } from "../types";
import { ChainData } from "../types";
import { BIRDEYE_ITEM } from "../utils/birdeyeUtils";
import { getPrice, getHypePrice } from "../utils/birdeyeUtils";

export const getVolumeData = async (req: Request, res: Response) => {
  try {
    const {
      timeRange = "24h",
      chain = "all",
      filterType,
      filterValue,
      startDate,
      endDate,
    } = req.query as {
      timeRange?: TimeRange | "custom";
      chain?: string;
      filterType?: FilterType;
      filterValue?: string;
      startDate?: string;
      endDate?: string;
    };

    let nowTimestamp = new Date().getTime();
    let time_from: number;

    if (timeRange === "custom") {
      if (!startDate || !endDate) {
        return res.status(400).json({
          status: false,
          message: "Start and end dates are required for custom range",
        });
      }

      time_from = new Date(startDate).getTime();
      nowTimestamp = new Date(endDate).getTime() + 86400000;
    } else {
      const days =
        timeRange === "24h"
          ? 1
          : timeRange === "72h"
          ? 3
          : timeRange === "week"
          ? 7
          : timeRange === "month"
          ? 30
          : 90;

      time_from = nowTimestamp - (nowTimestamp % 86400000) - days * 86400000;
    }

    let birdeye_data: Partial<Record<LowercaseChainName, BIRDEYE_ITEM[]>> = {
      ethereum: [],
      solana: [],
      avalanche: [],
      blast: [],
      base: [],
      arbitrum: [],
      bsc: [],
      abstract: [],
      hyperevm: [],
    };

    if (chain === "all") {
      for (const chain_name of Object.keys(
        CHAIN_NAME_TO_ID
      ) as LowercaseChainName[]) {
        if (LAYER2_CHAIN_IDS.includes(CHAIN_NAME_TO_ID[chain_name])) continue;

        if (chain_name === "hyperevm") {
          const hypePrice = await getHypePrice();
          console.log("Fetched HYPE price:", hypePrice);

          const interval =
            timeRange === "24h" || timeRange === "72h" ? 3600000 : 86400000;

          const hypeData: BIRDEYE_ITEM[] = [];
          let t = time_from;
          while (t <= nowTimestamp) {
            hypeData.push({
              unixTime: Math.floor(t / 1000),
              value: hypePrice,
            });
            t += interval;
          }

          console.log(`[HYPE - ALL]`);
          console.log(`Interval: ${interval}`);
          console.log(`From: ${new Date(time_from).toISOString()}`);
          console.log(`To  : ${new Date(nowTimestamp).toISOString()}`);
          console.log(`Generated: ${hypeData.length} points`);

          birdeye_data.hyperevm = hypeData;
        } else {
          const data = await getPrice(
            CHAIN_NAME_TO_ID[chain_name],
            Math.floor(time_from / 1000),
            Math.floor(nowTimestamp / 1000),
            timeRange === "custom" ? "month" : timeRange
          );
          birdeye_data[chain_name] = data || [];
        }
      }
    } else {
      if (chain === "hyperevm") {
        const hypePrice = await getHypePrice();
        console.log("leo fetched HYPE price:", hypePrice);

        const interval =
          timeRange === "24h" || timeRange === "72h" ? 3600000 : 86400000;

        const hypeData: BIRDEYE_ITEM[] = [];
        let t = time_from;
        while (t <= nowTimestamp) {
          hypeData.push({
            unixTime: Math.floor(t / 1000),
            value: hypePrice,
          });
          t += interval;
        }
        birdeye_data.hyperevm = hypeData;
      } else if (
        LAYER2_CHAIN_IDS.includes(CHAIN_NAME_TO_ID[chain as LowercaseChainName])
      ) {
        const ethData = await getPrice(
          ChainId.Ethereum,
          Math.floor(time_from / 1000),
          Math.floor(nowTimestamp / 1000),
          timeRange === "custom" ? "month" : timeRange
        );
        birdeye_data.ethereum = ethData || [];
        birdeye_data[chain as LowercaseChainName] = ethData || [];
      } else {
        const data = await getPrice(
          CHAIN_NAME_TO_ID[chain as LowercaseChainName],
          Math.floor(time_from / 1000),
          Math.floor(nowTimestamp / 1000),
          timeRange === "custom" ? "month" : timeRange
        );
        birdeye_data[chain as LowercaseChainName] = data || [];
      }
    }

    const chainFilter =
      chain === "all"
        ? Prisma.sql`T.chain_id IN (${Prisma.join(
            Object.values(CHAIN_NAME_TO_ID)
          )})`
        : Prisma.sql`T.chain_id = ${
            CHAIN_NAME_TO_ID[chain as LowercaseChainName]
          }`;

    let userFilter = Prisma.empty;
    if (filterType && filterValue) {
      switch (filterType) {
        case "referrer":
          userFilter = Prisma.sql`AND T.user_id IN (
            SELECT id::bigint 
            FROM public."User" 
            WHERE referred_by = ${filterValue}::bigint
          )`;
          break;

        case "user":
          const userId = parseInt(filterValue);
          if (isNaN(userId)) {
            return res.status(400).json({
              status: false,
              message: "Invalid user_id format",
            });
          }
          userFilter = Prisma.sql`AND T.user_id = ${userId}::bigint`;
          break;

        case "group":
          const groupId = parseInt(filterValue);
          if (isNaN(groupId)) {
            return res
              .status(400)
              .json({ status: false, message: "Invalid group_id format" });
          }
          const groupUsers = await prisma.groupStatus.findMany({
            where: { group_id: groupId },
            select: { user_id: true },
          });

          const userIds = groupUsers.map((user) => user.user_id);
          userFilter = Prisma.sql`AND T.user_id IN (${Prisma.join(userIds)})`;
          break;

        default:
          return res
            .status(400)
            .json({ status: false, message: "Invalid filter_type" });
      }
    }

    const timeGroup =
      timeRange === "24h" || timeRange === "72h" ? "hour" : "day";

    const rawData = await prisma.$queryRaw<
      {
        datetime: Date;
        chain_id: number;
        total_native: number;
      }[]
    >`
      SELECT
        DATE_TRUNC('${Prisma.raw(timeGroup)}', T.created_at) as datetime,
        T.chain_id,
        SUM(ABS(T.native_amount::numeric)) as total_native
      FROM public."Trade" T
      WHERE ${chainFilter} 
        ${userFilter}
        AND T.created_at >= to_timestamp(${time_from / 1000})
        AND T.created_at < to_timestamp(${nowTimestamp / 1000})
      GROUP BY DATE_TRUNC('${Prisma.raw(timeGroup)}', T.created_at), T.chain_id
      ORDER BY datetime ASC
    `;

    const birdeyeData =
      birdeye_data[
        chain === "all" ? "ethereum" : (chain as LowercaseChainName)
      ] || [];

    let result: ChainData[] = birdeyeData.map((item) => {
      const dateObj = new Date(item.unixTime * 1000);
      const hours = dateObj.getHours().toString().padStart(2, "0");
      const minutes = dateObj.getMinutes().toString().padStart(2, "0");

      const timeLabel =
        timeRange === "24h" || timeRange === "72h"
          ? `${dateObj.getMonth() + 1}/${dateObj.getDate()} ${hours}:${minutes}`
          : `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;

      return {
        timestamp: item.unixTime * 1000,
        time: timeLabel,
        chainVolumes: {
          solana: 0,
          ethereum: 0,
          avalanche: 0,
          blast: 0,
          base: 0,
          arbitrum: 0,
          bsc: 0,
          abstract: 0,
          hyperevm: 0,
        },
        total: 0,
      };
    });

    if (timeRange === "24h" || timeRange === "72h") {
      const now = new Date(nowTimestamp);
      const nowHours = now.getHours().toString().padStart(2, "0");
      const nowMinutes = now.getMinutes().toString().padStart(2, "0");

      result.push({
        timestamp: nowTimestamp,
        time: `${
          now.getMonth() + 1
        }/${now.getDate()} ${nowHours}:${nowMinutes}`,
        chainVolumes: {
          solana: 0,
          ethereum: 0,
          avalanche: 0,
          blast: 0,
          base: 0,
          arbitrum: 0,
          bsc: 0,
          abstract: 0,
          hyperevm: 0,
        },
        total: 0,
      });
    }

    for (const row of rawData) {
      const chain_name = getChainNameLowercase(row.chain_id as ChainId);
      if (!chain_name) continue;

      const birdeye_data_idx =
        timeRange === "24h" || timeRange === "72h"
          ? Math.floor((row.datetime.getTime() - time_from) / 3600000)
          : Math.floor((row.datetime.getTime() - time_from) / 86400000);

      let price;
      if (chain_name === "hyperevm") {
        price = birdeye_data.hyperevm?.[birdeye_data_idx]?.value || 0;
      } else if (LAYER2_CHAIN_IDS.includes(row.chain_id as ChainId)) {
        price = birdeye_data.ethereum?.[birdeye_data_idx]?.value || 0;
      } else {
        price =
          birdeye_data[chain_name as LowercaseChainName]?.[birdeye_data_idx]
            ?.value || 0;
      }

      const divisor = Math.pow(10, getNativeDecimals(row.chain_id as ChainId));
      const usdValue = (row.total_native / divisor) * price;

      if (birdeye_data_idx >= 0 && birdeye_data_idx < result.length) {
        result[birdeye_data_idx].total += usdValue;
        if (row.chain_id in ChainId) {
          const chainId = row.chain_id as ChainId;
          result[birdeye_data_idx].chainVolumes[CHAIN_ID_TO_NAME[chainId]] =
            (result[birdeye_data_idx].chainVolumes[CHAIN_ID_TO_NAME[chainId]] ||
              0) + usdValue;
        }
      } else {
        console.warn(
          "Missing result index for birdeye_data_idx:",
          birdeye_data_idx
        );
      }
    }
    res.status(200).json({
      status: true,
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "failed to fetch volume",
      error: error instanceof Error ? error.message : "error",
    });
  }
};

export const getTransactionData = async (req: Request, res: Response) => {
  try {
    const {
      timeRange = "week",
      chain = "all",
      filterType,
      filterValue,
    } = req.query as {
      timeRange?: TimeRange;
      chain?: string;
      filterType?: FilterType;
      filterValue?: string;
    };

    if (!["week", "month", "3month"].includes(timeRange)) {
      return res
        .status(400)
        .json({ status: false, message: "Invalid time range" });
    }

    const nowTimestamp = new Date().getTime();
    const days = timeRange === "week" ? 7 : timeRange === "month" ? 30 : 90;
    const time_from =
      nowTimestamp - (nowTimestamp % 86400000) - days * 86400000;

    const chainFilter =
      chain === "all"
        ? Prisma.sql`T.chain_id IN (${Prisma.join(
            Object.values(CHAIN_NAME_TO_ID)
          )})`
        : Prisma.sql`T.chain_id = ${
            CHAIN_NAME_TO_ID[chain as LowercaseChainName]
          }`;

    let userFilter = Prisma.empty;
    if (filterType && filterValue) {
      switch (filterType) {
        case "referrer":
          userFilter = Prisma.sql`AND T.user_id IN (
            SELECT id::bigint 
            FROM public."User" 
            WHERE referred_by = ${filterValue}::bigint
          )`;
          break;

        case "user":
          const userId = parseInt(filterValue);
          if (isNaN(userId)) {
            return res.status(400).json({
              status: false,
              message: "Invalid user_id format",
            });
          }
          userFilter = Prisma.sql`AND T.user_id = ${userId}::bigint`;
          break;

        case "group":
          const groupId = parseInt(filterValue);
          if (isNaN(groupId)) {
            return res
              .status(400)
              .json({ status: false, message: "Invalid group_id format" });
          }
          const groupUsers = await prisma.groupStatus.findMany({
            where: { group_id: groupId },
            select: { user_id: true },
          });

          const userIds = groupUsers.map((user) => user.user_id);
          userFilter = Prisma.sql`AND T.user_id IN (${Prisma.join(userIds)})`;
          break;

        default:
          return res
            .status(400)
            .json({ status: false, message: "Invalid filter_type" });
      }
    }

    const rawData = await prisma.$queryRaw<
      {
        datetime: Date;
        chain_id: number;
        count: number;
      }[]
    >`
      SELECT
        DATE_TRUNC('day', T.created_at) as datetime,
        T.chain_id,
        COUNT(*) as count
      FROM public."Trade" T
      WHERE ${chainFilter} 
        ${userFilter}
        AND T.created_at >= to_timestamp(${time_from / 1000})
        AND T.created_at < to_timestamp(${nowTimestamp / 1000})
      GROUP BY DATE_TRUNC('day', T.created_at), T.chain_id
      ORDER BY datetime ASC
    `;

    let result: ChainData[] = [];
    const dateMap = new Map<string, ChainData>();

    for (let t = time_from; t < nowTimestamp; t += 86400000) {
      const date = new Date(t);
      const timeLabel = `${date.getMonth() + 1}/${date.getDate()}`;
      const data: ChainData = {
        timestamp: t,
        time: timeLabel,
        chainVolumes: {
          solana: 0,
          ethereum: 0,
          avalanche: 0,
          blast: 0,
          base: 0,
          arbitrum: 0,
          bsc: 0,
          abstract: 0,
          hyperevm: 0,
        },
        total: 0,
      };
      result.push(data);
      dateMap.set(timeLabel, data);
    }

    for (const row of rawData) {
      const date = new Date(row.datetime);
      const timeLabel = `${date.getMonth() + 1}/${date.getDate()}`;
      const data = dateMap.get(timeLabel);
      if (data && row.chain_id in ChainId) {
        data.chainVolumes[CHAIN_ID_TO_NAME[row.chain_id as ChainId]] = Number(
          row.count
        );
        data.total += Number(row.count);
      }
    }

    res.status(200).json({
      status: true,
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "failed to fetch transaction data",
      error: error instanceof Error ? error.message : "error",
    });
  }
};

export const getUserData = async (req: Request, res: Response) => {
  try {
    const {
      timeRange = "week",
      chain = "all",
      filterType,
      filterValue,
    } = req.query as {
      timeRange?: TimeRange;
      chain?: string;
      filterType?: FilterType;
      filterValue?: string;
    };

    if (!["week", "month", "3month"].includes(timeRange)) {
      return res
        .status(400)
        .json({ status: false, message: "Invalid time range" });
    }

    const nowTimestamp = new Date().getTime();
    const days = timeRange === "week" ? 7 : timeRange === "month" ? 30 : 90;
    const time_from =
      nowTimestamp - (nowTimestamp % 86400000) - days * 86400000;

    const chainFilter =
      chain === "all"
        ? Prisma.sql`T.chain_id IN (${Prisma.join(
            Object.values(CHAIN_NAME_TO_ID)
          )})`
        : Prisma.sql`T.chain_id = ${
            CHAIN_NAME_TO_ID[chain as LowercaseChainName]
          }`;

    let userFilter = Prisma.empty;
    if (filterType && filterValue) {
      switch (filterType) {
        case "referrer":
          userFilter = Prisma.sql`AND T.user_id IN (
            SELECT id::bigint 
            FROM public."User" 
            WHERE referred_by = ${filterValue}::bigint
          )`;
          break;

        case "user":
          const userId = parseInt(filterValue);
          if (isNaN(userId)) {
            return res.status(400).json({
              status: false,
              message: "Invalid user_id format",
            });
          }
          userFilter = Prisma.sql`AND T.user_id = ${userId}::bigint`;
          break;

        case "group":
          const groupId = parseInt(filterValue);
          if (isNaN(groupId)) {
            return res
              .status(400)
              .json({ status: false, message: "Invalid group_id format" });
          }
          const groupUsers = await prisma.groupStatus.findMany({
            where: { group_id: groupId },
            select: { user_id: true },
          });

          const userIds = groupUsers.map((user) => user.user_id);
          userFilter = Prisma.sql`AND T.user_id IN (${Prisma.join(userIds)})`;
          break;

        default:
          return res
            .status(400)
            .json({ status: false, message: "Invalid filter_type" });
      }
    }

    const rawData = await prisma.$queryRaw<
      {
        datetime: Date;
        chain_id: number;
        count: number;
      }[]
    >`
      SELECT
        DATE_TRUNC('day', T.created_at) as datetime,
        T.chain_id,
        COUNT(DISTINCT T.user_id) as count
      FROM public."Trade" T
      WHERE ${chainFilter} 
        ${userFilter}
        AND T.created_at >= to_timestamp(${time_from / 1000})
        AND T.created_at < to_timestamp(${nowTimestamp / 1000})
      GROUP BY DATE_TRUNC('day', T.created_at), T.chain_id
      ORDER BY datetime ASC
    `;

    let result: ChainData[] = [];
    const dateMap = new Map<string, ChainData>();

    for (let t = time_from; t < nowTimestamp; t += 86400000) {
      const date = new Date(t);
      const timeLabel = `${date.getMonth() + 1}/${date.getDate()}`;
      const data: ChainData = {
        timestamp: t,
        time: timeLabel,
        chainVolumes: {
          solana: 0,
          ethereum: 0,
          avalanche: 0,
          blast: 0,
          base: 0,
          arbitrum: 0,
          bsc: 0,
          abstract: 0,
          hyperevm: 0,
        },
        total: 0,
      };
      result.push(data);
      dateMap.set(timeLabel, data);
    }

    for (const row of rawData) {
      const date = new Date(row.datetime);
      const timeLabel = `${date.getMonth() + 1}/${date.getDate()}`;
      const data = dateMap.get(timeLabel);
      if (data && row.chain_id in ChainId) {
        data.chainVolumes[CHAIN_ID_TO_NAME[row.chain_id as ChainId]] = Number(
          row.count
        );
        data.total += Number(row.count);
      }
    }

    res.status(200).json({
      status: true,
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "failed to fetch user data",
      error: error instanceof Error ? error.message : "error",
    });
  }
};
