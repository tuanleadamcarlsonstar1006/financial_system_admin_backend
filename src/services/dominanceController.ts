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
import { ChainData } from "../types";
import { BIRDEYE_ITEM } from "../utils/birdeyeUtils";
import { TimeRange, FilterType } from "../types";
import { getPrice, getHypePrice } from "../utils/birdeyeUtils";

async function getMarketVolumeDataPerChain(
  chainName: string,
  time_from: number,
  time_to: number
): Promise<Record<number, number>> {
  try {
    const response = await axios.get(
      `https://api.llama.fi/overview/dexs/${chainName}?excludeTotalDataChartBreakdown=true`
    );

    if (!response.data?.totalDataChart) {
      console.error(`Invalid market volume format for chain: ${chainName}`);
      return {};
    }

    const marketVolumes: Record<number, number> = {};

    for (const [timestamp, volume] of response.data.totalDataChart) {
      const unixSeconds = Number(timestamp);
      const millis = unixSeconds * 1000;
      if (millis >= time_from && millis < time_to) {
        marketVolumes[unixSeconds] = Number(volume);
      }
    }

    return marketVolumes;
  } catch (error) {
    console.error(`Failed to fetch market volumes for ${chainName}:`, error);
    return {};
  }
}

export const getdominanceData = async (req: Request, res: Response) => {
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

    const now = new Date();
    const nowTimestamp = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();

    const days = timeRange === "week" ? 7 : timeRange === "month" ? 30 : 90;
    const time_from = nowTimestamp - days * 86400000;

    const birdeye_data: Partial<Record<LowercaseChainName, BIRDEYE_ITEM[]>> = {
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
        if (
          LAYER2_CHAIN_IDS.includes(CHAIN_NAME_TO_ID[chain_name]) ||
          chain_name === "hyperevm"
        )
          continue;
        const data = await getPrice(
          CHAIN_NAME_TO_ID[chain_name],
          Math.floor(time_from / 1000),
          Math.floor(nowTimestamp / 1000),
          timeRange
        );

        if (!data)
          return res
            .status(500)
            .json({ status: false, message: "Failed to fetch birdeye data" });
        birdeye_data[chain_name] = data;
      }

      const hypePrice = await getHypePrice();
      const hypData = Array(days)
        .fill(0)
        .map((_, idx) => ({
          unixTime: Math.floor((time_from + idx * 86400000) / 1000),
          value: hypePrice,
        }));
      birdeye_data.hyperevm = hypData;
    } else {
      if (
        LAYER2_CHAIN_IDS.includes(CHAIN_NAME_TO_ID[chain as LowercaseChainName])
      ) {
        const ethData = await getPrice(
          ChainId.Ethereum,
          Math.floor(time_from / 1000),
          Math.floor(nowTimestamp / 1000),
          timeRange
        );
        if (!ethData)
          return res.status(500).json({
            status: false,
            message: `Failed to fetch Ethereum data for L2: ${chain}`,
          });
        birdeye_data.ethereum = ethData;
        birdeye_data[chain as LowercaseChainName] = ethData;
      } else if (chain === "hyperevm") {
        const hypePrice = await getHypePrice();
        const hypData = Array(days)
          .fill(0)
          .map((_, idx) => ({
            unixTime: Math.floor((time_from + idx * 86400000) / 1000),
            value: hypePrice,
          }));
        birdeye_data.hyperevm = hypData;
      } else {
        const data = await getPrice(
          CHAIN_NAME_TO_ID[chain as LowercaseChainName],
          Math.floor(time_from / 1000),
          Math.floor(nowTimestamp / 1000),
          timeRange
        );
        if (!data)
          return res.status(500).json({
            status: false,
            message: `Failed to fetch data for chain: ${chain}`,
          });
        birdeye_data[chain as LowercaseChainName] = data;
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
            SELECT id::bigint FROM public."User" WHERE referred_by = ${filterValue}::bigint
          )`;
          break;
        case "user":
          const userId = parseInt(filterValue);
          if (isNaN(userId))
            return res
              .status(400)
              .json({ status: false, message: "Invalid user_id format" });
          userFilter = Prisma.sql`AND T.user_id = ${userId}::bigint`;
          break;
        case "group":
          const groupId = parseInt(filterValue);
          if (isNaN(groupId))
            return res
              .status(400)
              .json({ status: false, message: "Invalid group_id format" });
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
        total_native: number;
      }[]
    >`
      SELECT
        DATE_TRUNC('day', T.created_at) as datetime,
        T.chain_id,
        SUM(ABS(T.native_amount::numeric)) as total_native
      FROM public."Trade" T
      WHERE ${chainFilter} ${userFilter}
        AND T.created_at >= to_timestamp(${time_from / 1000})
        AND T.created_at < to_timestamp(${nowTimestamp / 1000})
      GROUP BY DATE_TRUNC('day', T.created_at), T.chain_id
      ORDER BY datetime ASC
    `;

    const birdeyeData =
      birdeye_data[
        chain === "all" ? "ethereum" : (chain as LowercaseChainName)
      ] || [];

    let result: ChainData[] = birdeyeData.map((item) => {
      const dateObj = new Date(item.unixTime * 1000);
      const timeLabel = `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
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

    for (const row of rawData) {
      const chain_name = getChainNameLowercase(row.chain_id as ChainId);
      if (!chain_name) continue;
      const idx = Math.floor((row.datetime.getTime() - time_from) / 86400000);
      const price = LAYER2_CHAIN_IDS.includes(row.chain_id as ChainId)
        ? birdeye_data.ethereum?.[idx]?.value || 0
        : birdeye_data[chain_name]?.[idx]?.value || 0;
      const divisor = Math.pow(10, getNativeDecimals(row.chain_id as ChainId));
      const usdValue = (row.total_native / divisor) * price;
      result[idx].total += usdValue;
      if (row.chain_id in ChainId) {
        result[idx].chainVolumes[CHAIN_ID_TO_NAME[row.chain_id as ChainId]] =
          usdValue;
      }
    }

    const marketVolumeMap: Partial<
      Record<LowercaseChainName, Record<number, number>>
    > = {};
    for (const [chainName, chainId] of Object.entries(CHAIN_NAME_TO_ID) as [
      LowercaseChainName,
      ChainId
    ][]) {
      const chainNameForApi =
        chainId === ChainId.HyperEVM ? "hyperliquid l1" : chainName;
      const chainVolume = await getMarketVolumeDataPerChain(
        chainNameForApi,
        time_from,
        nowTimestamp
      );
      marketVolumeMap[chainName] = chainVolume;
    }

    result = result.map((item) => {
      const updatedItem: ChainData = {
        timestamp: item.timestamp,
        time: item.time,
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

      for (const [chainName, chainId] of Object.entries(CHAIN_NAME_TO_ID) as [
        LowercaseChainName,
        ChainId
      ][]) {
        const ourVolume = Number(
          item.chainVolumes[CHAIN_ID_TO_NAME[chainId]] ?? 0
        );
        const marketVolume =
          marketVolumeMap[chainName]?.[Math.floor(item.timestamp / 1000)] ?? 0;

        let dominance = 0;
        if (marketVolume > 0 && ourVolume > 0) {
          dominance = (ourVolume / marketVolume) * 100;
        }

        updatedItem.chainVolumes[CHAIN_ID_TO_NAME[chainId]] = Number(
          dominance.toFixed(9)
        );
      }

      updatedItem.total = 100;
      return updatedItem;
    });

    if (result.length > 0) {
      const lastItem = result[result.length - 1];
      const isLastZero = Object.entries(CHAIN_NAME_TO_ID).every(
        ([chainName, chainId]) => {
          return (
            Number(lastItem.chainVolumes[CHAIN_ID_TO_NAME[chainId]] ?? 0) === 0
          );
        }
      );
      if (isLastZero) {
        result.pop();
      }
    }

    res.status(200).json({
      status: true,
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: "failed to fetch data",
      error: error instanceof Error ? error.message : "error",
    });
  }
};
