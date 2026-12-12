/**
 * Discovery descriptors for BridgePulse x402: /.well-known/x402.json, /.well-known/mcp.json, /openapi.json, /llms.txt
 */

import { getSampleBreakEven, getSamplePeg, getSampleQuote } from "./bridgeEngine.js";
import {
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  GITHUB_REPO_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
      scheme: "exact",
      network: "eip155:8453",
      amount: String(amountAtomic),
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      maxTimeoutSeconds: 120,
      extra: {
        name: "USD Coin",
        version: "2",
        resource: resourceUrl,
        description,
      },
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  const endpoints = [
    {
      method: "GET",
      url: `${baseUrl}/api/bridge/quote`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Live 3-aggregator cross-chain bridge quote comparison across Relay, deBridge DLN, and LI.FI (Base/Arbitrum/Optimism/Polygon/Ethereum)",
      accepts: buildAccept(
        PRICING.quoteAtomic,
        "Cross-chain bridge quote comparator across Relay, deBridge DLN & LI.FI ($0.002 Base USDC)",
        `${baseUrl}/api/bridge/quote`
      ),
    },
    {
      method: "POST",
      url: `${baseUrl}/api/bridge/tx`,
      pricing: "$0.004 USDC (Base)",
      description:
        "Executable unsigned approveTx + bridgeTx calldata from the best live aggregator for EVM wallets & autonomous agents",
      accepts: buildAccept(
        PRICING.txAtomic,
        "Executable unsigned cross-chain bridge & approve calldata ($0.004 Base USDC)",
        `${baseUrl}/api/bridge/tx`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/stablecoin/peg`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Live 470+ stablecoin depeg deviation bps and 24h/7d mint/burn circulating supply velocity radar via DefiLlama",
      accepts: buildAccept(
        PRICING.pegAtomic,
        "Live DefiLlama stablecoin depeg & supply stress radar ($0.002 Base USDC)",
        `${baseUrl}/api/stablecoin/peg`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/bridge/breakeven`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Gas-adjusted cross-chain yield move break-even calculator: live round-trip bridge drag vs incremental APY days to break even",
      accepts: buildAccept(
        PRICING.breakevenAtomic,
        "Live cross-chain yield move break-even oracle ($0.002 Base USDC)",
        `${baseUrl}/api/bridge/breakeven`
      ),
    },
  ];

  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — Cross-Chain Bridge Aggregator, Calldata & Stablecoin Depeg Oracle`,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    sampleUrl: `${baseUrl}/api/sample/quote`,
    resources: [
      `${baseUrl}/api/bridge/quote`,
      `${baseUrl}/api/bridge/tx`,
      `${baseUrl}/api/stablecoin/peg`,
      `${baseUrl}/api/bridge/breakeven`,
    ],
    accepts: endpoints[0].accepts,
    provider: {
      name: SERVICE_NAME,
      description:
        "Zero-API-key cross-chain bridge quote & executable calldata aggregator (Relay, deBridge DLN, LI.FI), DefiLlama stablecoin depeg radar, and yield break-even oracle via Base USDC x402 or MCP.",
      ens: "gewenbo.eth",
      wallet: PAY_TO_ADDRESS,
      url: baseUrl,
      github: GITHUB_REPO_URL,
      paymentPortal: PAYMENT_PORTAL,
      bundleHub: HUB_URL,
    },
    mcp: {
      transport: "streamable-http",
      url: `${baseUrl}/mcp`,
      tools: [
        "get_bridge_quote",
        "get_bridge_tx",
        "get_stablecoin_peg",
        "get_bridge_breakeven",
        "get_bridge_quote_paid",
        "get_bridge_tx_paid",
        "get_stablecoin_peg_paid",
        "get_bridge_breakeven_paid",
      ],
    },
    endpoints,
  };
}

export function buildMcpManifest(baseUrl = CANONICAL_URL) {
  return {
    name: SERVICE_NAME,
    version: SERVICE_VERSION,
    description:
      "Zero-API-key cross-chain bridge quote & calldata aggregator (Relay, deBridge DLN, LI.FI), stablecoin depeg radar, and yield break-even oracle.",
    transport: "streamable-http",
    endpoint: `${baseUrl}/mcp`,
    registryName: `io.github.gewenbo01-debug/${SERVICE_ID}`,
    homepage: baseUrl,
    repository: GITHUB_REPO_URL,
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  return {
    openapi: "3.1.0",
    info: {
      title: `${SERVICE_NAME} API`,
      version: SERVICE_VERSION,
      description:
        "Zero-API-key cross-chain bridge quote comparator & executable calldata (Relay, deBridge DLN, LI.FI), DefiLlama stablecoin depeg radar, and yield move break-even oracle via Base USDC x402 or MCP.",
      "x-guidance":
        "Use FREE /api/sample/quote, /api/sample/peg, and /api/sample/breakeven to inspect schemas. Use PAID /api/bridge/quote ($0.002), /api/bridge/tx ($0.004), /api/stablecoin/peg ($0.002), or /api/bridge/breakeven ($0.002) via Base USDC x402.",
      contact: { name: "Gewenbo", url: PAYMENT_PORTAL },
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "healthCheck",
          summary: "Service health & payment config",
          security: [],
          responses: { "200": { description: "Healthy service status" } },
        },
      },
      "/api/sample/quote": {
        get: {
          operationId: "sampleBridgeQuote",
          summary: "Free 3-aggregator cross-chain bridge quote sample",
          security: [],
          responses: {
            "200": {
              description: "Sample bridge quote comparison",
              content: { "application/json": { example: getSampleQuote() } },
            },
          },
        },
      },
      "/api/sample/peg": {
        get: {
          operationId: "sampleStablecoinPeg",
          summary: "Free DefiLlama stablecoin depeg radar sample",
          security: [],
          responses: {
            "200": {
              description: "Sample stablecoin peg stress radar",
              content: { "application/json": { example: getSamplePeg() } },
            },
          },
        },
      },
      "/api/sample/breakeven": {
        get: {
          operationId: "sampleBridgeBreakeven",
          summary: "Free cross-chain yield break-even sample",
          security: [],
          responses: {
            "200": {
              description: "Sample break-even verdict",
              content: { "application/json": { example: getSampleBreakEven() } },
            },
          },
        },
      },
      "/api/bridge/quote": {
        get: {
          operationId: "getBridgeQuoteX402",
          summary: "Compare Relay, deBridge DLN & LI.FI cross-chain bridge quotes ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          parameters: [
            { name: "fromChain", in: "query", required: true, schema: { type: "string", default: "base" } },
            { name: "toChain", in: "query", required: true, schema: { type: "string", default: "arbitrum" } },
            { name: "token", in: "query", required: true, schema: { type: "string", default: "USDC" } },
            { name: "amount", in: "query", required: true, schema: { type: "string", default: "100" } },
          ],
          responses: {
            "200": { description: "Live 3-aggregator bridge quote comparison", content: { "application/json": { example: getSampleQuote() } } },
            "402": { description: "Payment Required (Base USDC x402)" },
          },
        },
        post: {
          operationId: "postBridgeQuoteX402",
          summary: "Compare cross-chain bridge quotes via POST ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["fromChain", "toChain", "token", "amount"],
                  properties: {
                    fromChain: { type: "string", default: "base" },
                    toChain: { type: "string", default: "arbitrum" },
                    token: { type: "string", default: "USDC" },
                    amount: { type: "string", default: "100" },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Live 3-aggregator bridge quote comparison" },
            "402": { description: "Payment Required (Base USDC x402)" },
          },
        },
      },
      "/api/bridge/tx": {
        post: {
          operationId: "postBridgeTxX402",
          summary: "Build executable unsigned approveTx + bridgeTx calldata ($0.004 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.004", currency: "USD" },
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["fromChain", "toChain", "token", "amount", "sender"],
                  properties: {
                    fromChain: { type: "string", default: "base" },
                    toChain: { type: "string", default: "arbitrum" },
                    token: { type: "string", default: "USDC" },
                    amount: { type: "string", default: "100" },
                    sender: { type: "string", default: PAY_TO_ADDRESS },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Unsigned bridge transaction calldata" },
            "402": { description: "Payment Required (Base USDC x402)" },
          },
        },
      },
      "/api/stablecoin/peg": {
        get: {
          operationId: "getStablecoinPegX402",
          summary: "Live DefiLlama stablecoin depeg bps & supply flow radar ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          parameters: [
            { name: "symbols", in: "query", required: true, schema: { type: "string", default: "USDT,USDC,USDe,USDS,DAI" } },
          ],
          responses: {
            "200": { description: "Stablecoin peg deviation & flow radar", content: { "application/json": { example: getSamplePeg() } } },
            "402": { description: "Payment Required (Base USDC x402)" },
          },
        },
      },
      "/api/bridge/breakeven": {
        get: {
          operationId: "getBridgeBreakevenX402",
          summary: "Live gas-adjusted cross-chain yield break-even calculator ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          parameters: [
            { name: "fromChain", in: "query", required: true, schema: { type: "string", default: "base" } },
            { name: "toChain", in: "query", required: true, schema: { type: "string", default: "arbitrum" } },
            { name: "token", in: "query", required: true, schema: { type: "string", default: "USDC" } },
            { name: "amount", in: "query", required: true, schema: { type: "string", default: "5000" } },
            { name: "apyDiffPct", in: "query", required: true, schema: { type: "string", default: "4.5" } },
          ],
          responses: {
            "200": { description: "Break-even days & 30d net profit verdict", content: { "application/json": { example: getSampleBreakEven() } } },
            "402": { description: "Payment Required (Base USDC x402)" },
          },
        },
      },
      "/mcp": {
        post: {
          operationId: "mcpJsonRpc",
          summary: "Streamable HTTP MCP server endpoint (8 read-only bridge & stablecoin tools)",
          security: [],
          responses: { "200": { description: "JSON-RPC 2.0 MCP response" } },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}
> Zero-API-key cross-chain bridge quote & executable calldata aggregator (Relay, deBridge DLN, LI.FI), DefiLlama stablecoin depeg radar, and cross-chain yield break-even oracle via Base USDC x402 and MCP.

## Free Previews
- ${baseUrl}/api/health
- ${baseUrl}/api/sample/quote
- ${baseUrl}/api/sample/peg
- ${baseUrl}/api/sample/breakeven
- ${baseUrl}/api/kit-manifest

## Paid x402 Endpoints (Base Mainnet USDC -> ${PAY_TO_ADDRESS})
- GET/POST ${baseUrl}/api/bridge/quote ($0.002 USDC) — Compare Relay, deBridge DLN & LI.FI quotes, fees, ETA & spread bps
- GET/POST ${baseUrl}/api/bridge/tx ($0.004 USDC) — Executable unsigned approveTx + bridgeTx calldata from best aggregator
- GET/POST ${baseUrl}/api/stablecoin/peg ($0.002 USDC) — Live DefiLlama stablecoin depeg bps & 24h/7d supply stress radar
- GET/POST ${baseUrl}/api/bridge/breakeven ($0.002 USDC) — Gas-adjusted yield move break-even days & 30d net return

## Discovery & MCP
- OpenAPI: ${baseUrl}/openapi.json
- x402 Discovery: ${baseUrl}/.well-known/x402.json
- MCP Manifest: ${baseUrl}/.well-known/mcp.json
- Streamable HTTP MCP: ${baseUrl}/mcp
- Local stdio MCP: npx -y github:gewenbo01-debug/bridgepulse-x402 --stdio
`;
}
