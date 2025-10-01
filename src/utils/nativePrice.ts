import axios from "axios";
import { ChainId } from "../types";
import { ACTIVE_CHAIN_IDS, getChainConfig } from "./chainUtils";

type CoinBasePriceFeedType = {
  amount: number;
  base: string;
  currency: string;
};

export const pullNativePrices = async () => {
  const nativeUSDPrices: Record<ChainId, number> = ACTIVE_CHAIN_IDS.reduce(
    (acc, chainId) => {
      acc[chainId] = 0;
      return acc;
    },
    {} as Record<ChainId, number>
  );

  const [{ data: coinbaseData }, { data: bnbData }] =
    await Promise.all([
      axios
        .get("https://api.coinbase.com/v2/prices/usd/spot")
        .then((res) => res.data as { data: CoinBasePriceFeedType[] }),
      axios
        .get("https://api.coinbase.com/v2/prices/bnb-usd/spot")
        .then((res) => res.data),
    ]);

  coinbaseData.push(bnbData);

  const formatted: Record<string, number> = {};
  coinbaseData.forEach((feed) => (formatted[feed.base] = feed.amount));
  ACTIVE_CHAIN_IDS.forEach(
    (chainId) =>
      (nativeUSDPrices[chainId] = formatted[getChainConfig(chainId).symbol] || 0)
  );

  return nativeUSDPrices;
};
