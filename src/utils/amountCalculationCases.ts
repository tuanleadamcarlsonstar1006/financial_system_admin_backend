import { ChainId } from "../types";
import { getNativeDecimals } from "../utils/chainUtils";

const chains = [
  ChainId.Ethereum,
  ChainId.Solana,
  ChainId.Avalanche,
  ChainId.Blast,
  ChainId.Base,
  ChainId.Arbitrum,
  // ChainId.Fantom,
  ChainId.Abstract,
  ChainId.Bsc,
];

export const generateAmountCalculationCases = (
  chainPrices: Record<ChainId, number>,
  useFeeAmount: boolean = false,
  revSharePercentage: string = "1"
) => {
  return chains
    .map((chainId) => {
      const price =
        chainId === ChainId.Abstract
          ? chainPrices[ChainId.Ethereum]
          : chainPrices[chainId];
      const amountField = useFeeAmount ? "T.fee_amount" : "T.native_amount";
      const multiplier = useFeeAmount ? `*${revSharePercentage}/100` : "";

      return `WHEN T.chain_id = ${chainId} THEN ABS(CAST(${amountField} as decimal)${multiplier}*${+price}/${
        10 ** getNativeDecimals(chainId)
      })`;
    })
    .join("\n                ");
};
