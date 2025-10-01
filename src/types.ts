import { Query } from "express-serve-static-core";
export interface TypedRequestQuery<T extends Query> extends Express.Request {
  query: T;
}

export enum ChainId {
  Ethereum = 1,
  // Goerli = 5,
  Avalanche = 43114,
  Solana = 1399811149,
  Blast = 81457,
  Base = 8453,
  Arbitrum = 42161,
  // Fantom = 250,
  Bsc = 56,
  Abstract = 2741,
  // Sepolia = 11155111,
  // AbstractTestnet = 11124,
  // Berachain = 80094,
  HyperEVM = 999,
}

export type ChainConfig = {
  name: string;
  symbol: string;
  explorerUrl: string;
  decimal: number;
};

export type LowercaseChainName =
  | "ethereum"
  | "solana"
  | "avalanche"
  | "blast"
  | "base"
  | "arbitrum"
  | "bsc"
  | "abstract"
  | "hyperevm";
// | "berachain";
// | "fantom"
// | "sepolia";
// | "abstract-testnet";

export interface ChainData {
  timestamp: number;
  time?: string;
  chainVolumes: Partial<Record<LowercaseChainName, number>>;
  total: number;
}

export type TimeRange = "24h" | "72h" | "week" | "month" | "3month";
export type VolumeTimeRange =
  | "24h"
  | "72h"
  | "week"
  | "month"
  | "3month"
  | "custom";
export type FilterType = "referrer" | "group" | "user";
