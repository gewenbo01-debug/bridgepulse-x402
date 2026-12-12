/**
 * Core configuration for BridgePulse x402.
 */

export const SERVICE_ID = "bridgepulse-x402";
export const SERVICE_NAME = "BridgePulse x402";
export const SERVICE_VERSION = "1.0.0";
export const CANONICAL_URL = "https://bridgepulse.psyverse.fun";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/bridgepulse-x402";
export const GLAMA_CONNECTOR_URL =
  "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/bridgepulse-x402";
export const GLAMA_BADGE_URL =
  "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/bridgepulse-x402/badges/score.svg";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payai.network";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";

export const LICENSE_SIGNING_SECRET =
  process.env.BRIDGEPULSE_LICENSE_SECRET || "bridgepulse-x402-router-kit-secret-2026";

export const PRICING = {
  quoteAtomic: "2000", // $0.002 USDC on Base
  txAtomic: "4000", // $0.004 USDC on Base
  pegAtomic: "2000", // $0.002 USDC on Base
  breakevenAtomic: "2000", // $0.002 USDC on Base
  kitUsd: 19,
  kitAtomic: 19_000_000,
};

export const CHAIN_REGISTRY = {
  base: {
    key: "base",
    name: "Base",
    chainId: 8453,
    nativeSymbol: "ETH",
    tokens: {
      USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
      ETH: { address: "0x0000000000000000000000000000000000000000", decimals: 18 },
    },
  },
  arbitrum: {
    key: "arbitrum",
    name: "Arbitrum",
    chainId: 42161,
    nativeSymbol: "ETH",
    tokens: {
      USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
      ETH: { address: "0x0000000000000000000000000000000000000000", decimals: 18 },
    },
  },
  optimism: {
    key: "optimism",
    name: "Optimism",
    chainId: 10,
    nativeSymbol: "ETH",
    tokens: {
      USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
      ETH: { address: "0x0000000000000000000000000000000000000000", decimals: 18 },
    },
  },
  polygon: {
    key: "polygon",
    name: "Polygon",
    chainId: 137,
    nativeSymbol: "POL",
    tokens: {
      USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
    },
  },
  ethereum: {
    key: "ethereum",
    name: "Ethereum",
    chainId: 1,
    nativeSymbol: "ETH",
    tokens: {
      USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
      ETH: { address: "0x0000000000000000000000000000000000000000", decimals: 18 },
    },
  },
};

export const EVM_PAYMENT_CHAINS = {
  base: {
    name: "Base Mainnet",
    chainId: 8453,
    nativeSymbol: "ETH",
    rpcUrl: "https://mainnet.base.org",
    rpcUrls: ["https://mainnet.base.org", "https://base-rpc.publicnode.com", "https://1rpc.io/base"],
    tokens: {
      USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
    },
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    name: "Arbitrum One",
    chainId: 42161,
    nativeSymbol: "ETH",
    rpcUrl: "https://arb1.arbitrum.io/rpc",
    rpcUrls: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://1rpc.io/arb"],
    tokens: {
      USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
    },
    explorer: "https://arbiscan.io/tx/",
  },
  optimism: {
    name: "Optimism",
    chainId: 10,
    nativeSymbol: "ETH",
    rpcUrl: "https://mainnet.optimism.io",
    rpcUrls: ["https://mainnet.optimism.io", "https://optimism-rpc.publicnode.com", "https://1rpc.io/op"],
    tokens: {
      USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
    },
    explorer: "https://optimistic.etherscan.io/tx/",
  },
  polygon: {
    name: "Polygon PoS",
    chainId: 137,
    nativeSymbol: "POL",
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    rpcUrls: ["https://polygon-bor-rpc.publicnode.com", "https://1rpc.io/matic", "https://polygon-rpc.com"],
    tokens: {
      USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
    },
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    name: "Ethereum Mainnet",
    chainId: 1,
    nativeSymbol: "ETH",
    rpcUrl: "https://ethereum-rpc.publicnode.com",
    rpcUrls: ["https://ethereum-rpc.publicnode.com", "https://1rpc.io/eth", "https://cloudflare-eth.com"],
    tokens: {
      USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
    },
    explorer: "https://etherscan.io/tx/",
  },
};

export const BRIDGEPULSE_GUIDES = [
  {
    slug: "base-to-arbitrum-usdc-bridge-fee-comparison",
    title: "Base to Arbitrum USDC Bridge Fees: Relay vs deBridge DLN vs LI.FI",
    description:
      "Live comparison of cross-chain USDC bridge output, relayer fees, and settlement speed across Relay, deBridge DLN, and LI.FI without API keys.",
    q1: "How much can routing across bridge aggregators save on Base to Arbitrum USDC transfers?",
    a1: "On a 100 USDC Base-to-Arbitrum transfer, Relay and deBridge DLN regularly deliver 99.92-99.97 USDC in ~1 second while fixed-fee routes on LI.FI deliver ~99.75 USDC in 18 minutes—a 21.8 bps spread ($21.75 saved per $10,000 bridged).",
    q2: "Does BridgePulse require LI.FI or Relay API keys?",
    a2: "No. BridgePulse queries public Relay, deBridge DLN, and LI.FI endpoints server-side and bills $0.002-$0.004 per call in Base USDC via x402.",
  },
  {
    slug: "autonomous-agent-cross-chain-calldata-x402",
    title: "Executable Cross-Chain Bridge Calldata API for AI Trading Agents",
    description:
      "How autonomous treasury and DeFi agents fetch unsigned ERC-20 approve and bridge deposit calldata across 5 EVM chains via Base USDC x402.",
    q1: "What does POST /api/bridge/tx return?",
    a1: "It returns normalized approveTx (when ERC-20 approval is needed) and bridgeTx objects containing to, data, value, chainId, and gasLimit from the top live aggregator.",
    q2: "Can agents force a specific aggregator like Relay or deBridge DLN?",
    a2: "Yes. Pass aggregator=relay, dln, or lifi, or omit it to automatically select the highest net destination amount.",
  },
  {
    slug: "stablecoin-depeg-stress-radar-defillama",
    title: "Real-Time Stablecoin Depeg & Mint/Burn Supply Stress Radar API",
    description:
      "Track live price deviation in basis points and 24h/7d circulating float flows across USDT, USDC, USDe, USDS, DAI, and PYUSD via DefiLlama.",
    q1: "How does BridgePulse classify stablecoin depeg risk?",
    a1: "Peg deviations under 15 bps are NORMAL, 15-40 bps trigger WATCH, and deviations above 40 bps trigger DEPEG_ALERT alongside 24h and 7d supply velocity.",
    q2: "How many stablecoins are indexed?",
    a2: "BridgePulse parses DefiLlama's 470+ pegged asset dataset with 5-minute in-memory caching for low-latency agent risk checks.",
  },
  {
    slug: "cross-chain-yield-breakeven-calculator",
    title: "Cross-Chain Yield Move Break-Even Calculator: Should You Bridge for APY?",
    description:
      "Calculate exact round-trip bridge drag, destination gas, and break-even days before chasing higher stablecoin APY on Arbitrum, Base, or Optimism.",
    q1: "When is bridging USDC for higher DeFi APY unprofitable?",
    a1: "If round-trip bridge slippage and gas exceed 14 days of incremental yield spread, moving capital destroys net 30-day return. /api/bridge/breakeven returns exact breakEvenDays and shouldBridge.",
    q2: "Can I pair BridgePulse with YieldPulse x402?",
    a2: "Yes. Fetch net APY differentials on yieldpulse.psyverse.fun and feed apyDiffPct into bridgepulse.psyverse.fun/api/bridge/breakeven.",
  },
  {
    slug: "self-host-multi-bridge-router-kit",
    title: "Self-Host Multi-Bridge Router & Depeg Monitor Without Enterprise Tiers",
    description:
      "Ship a zero-dependency Node ESM multi-bridge router (Relay + deBridge DLN + LI.FI + DefiLlama depeg guard) in minutes with the $19 Router Kit.",
    q1: "What is inside the $19 BridgePulse Router Kit ZIP?",
    a1: "Seven production ESM files: Relay/DLN/LI.FI adapters, parallel spread comparator, DefiLlama depeg monitor, break-even calculator, and x402 Base USDC paywall middleware.",
    q2: "How can I test or run BridgePulse locally?",
    a2: "Run npx -y github:gewenbo01-debug/bridgepulse-x402 --sample or --quote base arbitrum USDC 100 in any Node 20+ terminal.",
  },
];
