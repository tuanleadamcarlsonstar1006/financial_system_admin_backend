import { ChainId, ChainConfig, LowercaseChainName } from '../types';

// Map chain IDs to their lowercase names
export const CHAIN_ID_TO_NAME: Record<ChainId, LowercaseChainName> = {
  [ChainId.Ethereum]: "ethereum",
  [ChainId.Solana]: "solana",
  [ChainId.Avalanche]: "avalanche",
  [ChainId.Blast]: "blast",
  [ChainId.Base]: "base",
  [ChainId.Arbitrum]: "arbitrum",
  [ChainId.Bsc]: "bsc",
  [ChainId.Abstract]: "abstract",
  [ChainId.HyperEVM]: "hyperevm",
  // [ChainId.Fantom]: "fantom",
  // [ChainId.Berachain]: "berachain",
  // Development chains
  // [ChainId.Sepolia]: "sepolia",
  // [ChainId.AbstractTestnet]: "abstract-testnet",
};

// Map lowercase names to chain IDs
export const CHAIN_NAME_TO_ID: Record<LowercaseChainName, ChainId> = {
    ethereum: ChainId.Ethereum,
    solana: ChainId.Solana,
    avalanche: ChainId.Avalanche,
    blast: ChainId.Blast,
    base: ChainId.Base,
    arbitrum: ChainId.Arbitrum,
    bsc: ChainId.Bsc,
    abstract: ChainId.Abstract,
    hyperevm: ChainId.HyperEVM,
    // fantom: ChainId.Fantom,
    // berachain: ChainId.Berachain,
    // sepolia: ChainId.Sepolia,
    // "abstract-testnet": ChainId.AbstractTestnet,
};

// Layer 2 chains
export const LAYER2_CHAIN_IDS = [
  ChainId.Blast,
  ChainId.Base,
  ChainId.Arbitrum,
  ChainId.Abstract,
];

// Development chain IDs
export const DEV_CHAIN_IDS = [
  // ChainId.Sepolia,
  // ChainId.AbstractTestnet,
];

// Chain configurations
export const CHAIN_CONFIGS: Record<ChainId, ChainConfig> = {
  [ChainId.Ethereum]: {
    name: "Ethereum",
    symbol: "ETH",
    explorerUrl: "https://etherscan.io",
    decimal: 18,
  },
  [ChainId.Solana]: {
    name: "Solana",
    symbol: "SOL",
    explorerUrl: "https://solscan.io",
    decimal: 9,
  },
  [ChainId.Avalanche]: {
    name: "Avalanche",
    symbol: "AVAX",
    explorerUrl: "https://snowtrace.io",
    decimal: 18,
  },
  [ChainId.Blast]: {
    name: "Blast",
    symbol: "ETH",
    explorerUrl: "https://blastscan.io",
    decimal: 18,
  },
  [ChainId.Base]: {
    name: "Base",
    symbol: "ETH",
    explorerUrl: "https://basescan.org",
    decimal: 18,
  },
  [ChainId.Arbitrum]: {
    name: "Arbitrum",
    symbol: "ETH",
    explorerUrl: "https://arbiscan.io",
    decimal: 18,
  },
  [ChainId.Bsc]: {
    name: "BSC",
    symbol: "BNB",
    explorerUrl: "https://bscscan.com",
    decimal: 18,
  },
  [ChainId.Abstract]: {
    name: "Abstract",
    symbol: "ETH",
    explorerUrl: "https://abscan.org",
    decimal: 18,
  },
  [ChainId.HyperEVM]: {
    name: "HyperEVM",
    symbol: "HYPE",
    explorerUrl: "https://hypurrscan.io",
    decimal: 18,
  },
  // [ChainId.Fantom]: {
  //   name: "Fantom",
  //   symbol: "FTM",
  //   explorerUrl: "https://ftmscan.com",
  //   decimal: 18,
  // },
  // [ChainId.Berachain]: {
  //   name: "Berachain",
  //   symbol: "BERA",
  //   explorerUrl: "https://berascan.com",
  //   decimal: 18,
  // },
  // [ChainId.Sepolia]: {
  //   name: "Sepolia",
  //   symbol: "ETH",
  //   explorerUrl: "https://sepolia.etherscan.io",
  //   decimal: 18,
  // },
  // [ChainId.AbstractTestnet]: {
  //   name: "Abstract Testnet",
  //   symbol: "ETH",
  //   explorerUrl: "https://testnet.abscan.org",
  //   decimal: 18,
  // },  
};

// Chain-specific constants for Birdeye API
export const NATIVE_TOKEN_ADDRESSES: Partial<Record<ChainId, string>> = {
  [ChainId.Ethereum]: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
  [ChainId.Solana]: "So11111111111111111111111111111111111111112",
  [ChainId.Avalanche]: "0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7",
  [ChainId.Bsc]: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
};

// Active chain IDs used in the application
export const ACTIVE_CHAIN_IDS = [
  ChainId.Ethereum,
  ChainId.Solana,
  ChainId.Avalanche,
  ChainId.Blast,
  ChainId.Base,
  ChainId.Arbitrum,
  ChainId.Bsc,
  ChainId.Abstract,
  ChainId.HyperEVM,
];

// Helper functions
export const getChainName = (chainId: ChainId): string => CHAIN_CONFIGS[chainId].name;

export const getChainSymbol = (chainId: ChainId): string => CHAIN_CONFIGS[chainId].symbol;

export const getChainExplorerUrl = (chainId: ChainId): string => CHAIN_CONFIGS[chainId].explorerUrl;

export const getChainNameLowercase = (chainId: ChainId): LowercaseChainName | undefined => CHAIN_ID_TO_NAME[chainId];

export const getChainIdFromName = (name: LowercaseChainName): ChainId => CHAIN_NAME_TO_ID[name];

export const getNativeTokenAddress = (chainId: ChainId): string | undefined => NATIVE_TOKEN_ADDRESSES[chainId];

export const getChainConfig = (chainId: ChainId): ChainConfig => CHAIN_CONFIGS[chainId];

export const getNativeDecimals = (chainId: ChainId): number => CHAIN_CONFIGS[chainId].decimal;

export const isLayer2Chain = (chainId: ChainId): boolean => LAYER2_CHAIN_IDS.includes(chainId);

// export const isDevChain = (chainId: ChainId): boolean => DEV_CHAIN_IDS.includes(chainId);

export const isActiveChain = (chainId: ChainId): boolean => ACTIVE_CHAIN_IDS.includes(chainId); 