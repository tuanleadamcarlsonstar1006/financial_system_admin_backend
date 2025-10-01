import axios from "axios";
import { ChainId } from "../types";
import { getChainNameLowercase, getNativeTokenAddress } from "./chainUtils";

export interface BIRDEYE_ITEM {
  unixTime: number;
  value: number;
}

const BIRDEYE_API_KEY = process.env.BIRDEYE_API_KEY!;

export async function getPrice(
  chainId: number,
  time_from: number,
  time_to: number,
  timeRange: "24h" | "72h" | "week" | "month" | "3month"
): Promise<BIRDEYE_ITEM[] | null> {
  const address = getNativeTokenAddress(chainId);
  const chainName = getChainNameLowercase(chainId);

  if (!address || !chainName) return null;

  try {
    const response = await axios.get(
      "https://public-api.birdeye.so/defi/history_price",
      {
        params: {
          address,
          address_type: "token",
          type: timeRange === "24h" || timeRange === "72h" ? "1H" : "1D",
          time_from,
          time_to,
        },
        headers: {
          "x-chain": chainName,
          "X-API-KEY": BIRDEYE_API_KEY,
          accept: "application/json",
        },
      }
    );

    if (response.status !== 200 || response.data?.success !== true) {
      return null;
    }

    return response.data?.data?.items;
  } catch (error) {
    console.error(`Fetch error for ${chainId}:`, error);
    return null;
  }
}

export async function getMarketVolumeDataPerChain(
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

export const getHypePrice = async (): Promise<number> => {
  try {
    const response = await axios.post("https://api.hyperliquid.xyz/info", {
      type: "tokenDetails",
      tokenId: "0x0d01dc56dcaaca66ad901c959b4011ec",
    });
    return parseFloat(response.data.markPx);
  } catch (error) {
    return 0;
  }
};
